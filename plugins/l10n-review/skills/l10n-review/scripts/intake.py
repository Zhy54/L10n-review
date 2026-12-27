"""Create or extend a review from keyed originals. Use --translations for initial translations of gaps and reply.py for feedback."""
import argparse
import csv
import json
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path

import reply
import research
import rounds
import yiyue
from reply import require, string

PAIRED = 'duiye/1' in reply.DOCUMENTS


def originals(source, tracks):
    data = json.loads(source.read_bytes(), object_pairs_hook=reply.object_fields)
    if isinstance(data,dict):
        require(all(isinstance(v,str) for v in data.values()),
                'Expected flat source ID-to-string map. Use ordered records for nested inputs.')
        data = [dict(key=k,source=v) for k,v in data.items()]
    require(isinstance(data, list) and data, 'Expected an ordered source array or a flat source ID-to-string map')
    maps = []
    for path in tracks:
        values = {} if path == '-' else reply.parse(Path(path).read_bytes())
        require(path == '-' or bool(values), 'Expected original translations keyed by source ID')
        maps.append(values)
    seen = set()
    for item in data:
        require(isinstance(item, dict) and set(item) <= {'key','source','section','summary','context'}
                and all(isinstance(v,str) for v in item.values()), 'Invalid source fields')
        key = item.get('key')
        require(string(key) and string(item.get('source')) and key not in seen, f'Bad or duplicate key: {key}')
        seen.add(key)
        texts = []
        for values in maps:
            require(not values or key in values, f'Missing original key {key}. Use explicit empty text for a gap.')
            text = values.get(key, '')
            require(isinstance(text,str), f'Invalid original: {key}')
            texts.append(text)
        yield item, texts


def initial_translations(paths, records):
    if not paths:
        return {}
    require(len(paths)==(2 if PAIRED else 1), 'Supply one --translations file or - per side')
    originals = {item['key']:texts for item,texts in records}
    result = {}
    for i, path in enumerate(paths):
        if path == '-':
            continue
        values = reply.parse(Path(path).read_bytes())
        require(values, 'Expected translations keyed by source ID')
        for key, text in values.items():
            require(key in originals and string(text), f'Unknown key or empty translation: {key}')
            require(not originals[key][i].strip(), f'{key} already has an original. Use reply.py with a reason.')
            suffix = ('@zh-CN','@zh-TW')[i] if PAIRED else ''
            result[key+suffix] = text
    return result


def extend(doc, records, translations):
    paired = 'joint' in doc
    entries = doc.get('joint', {}).get('entries', [])
    used = {r['id'] for r in doc['rows']}
    for item, texts in records:
        key, source = item['key'], item['source']
        section = item.get('section') or '正文'
        if section not in doc['sections']:
            doc['sections'].append(section)
            doc['summaries'].append('')
        group = doc['sections'].index(section)
        summary = item.get('summary')
        if summary:
            require(doc['summaries'][group] in ('',summary), 'Conflicting section summary')
            doc['summaries'][group] = summary
        context = item.get('context','')
        if paired:
            import duiye
            pair = duiye.paired(doc['name'], [dict(key=key, en=source, section=section,
                code=str(len(entries)+1).zfill(3), why=context, tracks=[[('原译',t)] for t in texts])])
            entry = pair['joint']['entries'][0]
            entry['indices'] = [len(doc['rows']),len(doc['rows'])+1]
            entries.append(entry)
            rows = pair['rows']
        else:
            rows = [dict(id=key, en=source, context=context, tags=[], comments=[], selected='v1',
                         approved=None, fresh=False, doubt=False, request=False,
                         versions=[dict(id='v1', kind='reference', name='原译', source='输入文档', text=texts[0])])]
        for row in rows:
            require(row['id'] not in used, 'Already present: '+row['id'])
            used.add(row['id'])
            if row['id'] in translations:
                row['versions'].append(dict(id='v2',kind='revision',name='V2',source='输入文档',
                                            text=translations[row['id']]))
                row['selected'] = 'v2'
                row['initialTranslation'] = 'v2'
            row['group'] = group
            doc['rows'].append(row)


def snapshot(src, dest):
    # Hold the server lock and the reply writer lock until the copy is complete.
    with rounds.safe(src/'.session.lock').open('a+b') as lock:
        try:
            if os.name == 'nt':
                import msvcrt
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise ValueError('Project busy. Save and exit before extending.') from exc
        marker = src/'.reply.lock'
        with marker.open('xb'):
            pass
        try:
            reply.load_project(src)
            def exclude(folder, names):
                for name in names:
                    rounds.safe(Path(folder)/name)
                return {'.reply.lock','.session.lock','.round-session'}
            shutil.copytree(src, dest, ignore=exclude)
        finally:
            marker.unlink(missing_ok=True)


def prepare(args):
    dest = args.output.absolute()
    require(not dest.exists() and dest.suffix == ('.duiye' if PAIRED else '.yiyue'), 'Choose a new project path with matching suffix')
    require(len(args.original)==(2 if PAIRED else 1), 'Supply one original per target. Use - for a new language.')
    records = list(originals(args.source, args.original))
    translations = initial_translations(args.translations, records)
    history = getattr(args,'history',None)
    require(not (history and args.extend), 'Use --history only for a new book')
    if history:
        require(not dest.resolve().is_relative_to(history.resolve()), 'Choose an output outside the old project')
    if args.extend:
        src = args.extend.resolve()
        require(src.is_dir() and src.suffix==dest.suffix, 'Choose a matching project directory')
        require(not dest.resolve().is_relative_to(src) and not args.columns and not args.lang and not args.target,
                'Extend outside the existing project and retain its settings')
    with tempfile.TemporaryDirectory(dir=dest.parent) as directory:
        folder = Path(directory)/dest.name
        prior = None
        if args.extend:
            snapshot(src, folder)
            prior = research.saved(folder,reply.load_project(folder)[0])
            doc = rounds.read(folder/'manuscript.json')
            require((doc['format']=='duiye/1') == PAIRED, 'Wrong plugin for project')
            state = rounds.read(folder/'reviews.json')
            start = len(doc['rows'])
            extend(doc, records, translations)
            if PAIRED:
                state['joint']['entries'].extend(doc['joint']['entries'][start//2:])
            for field in ('sections','summaries'):
                previous = state[field]
                state[field] = previous + doc[field][len(previous):]
            for row in doc['rows'][start:]:
                state['rows'].append({k:v for k,v in row.items() if k not in ('en','comments')})
            rounds.write(folder/'reviews.json',state)
            rounds.write(folder/'manuscript.json',doc)
        else:
            require(args.lang and bool(args.columns)==PAIRED, 'Specify --lang and, for Duet only, --columns')
            doc = dict(name=dest.stem, sections=[], summaries=[], rows=[], language='und',
                       format='yiyue/1', title='双语审阅')
            if PAIRED:
                import duiye
                doc.update(format='duiye/1',language='mul',title='三语联合审校',
                           joint=dict(entries=[],default='all',build=duiye.VERSION))
            if args.target is not None:
                tag,sep,label = args.target.partition('=')
                require(re.fullmatch(r'[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*',tag)
                        and (not sep or (string(label,80) and label.isprintable())), 'Use --target TAG or TAG=LABEL')
                doc.update(language=tag,targetLabel=label.strip() or tag)
            extend(doc, records, translations)
            fingerprint = rounds.digest(rounds.encoded(doc))
            doc.update(id=('duiye-' if PAIRED else 'doc-')+fingerprint[:22], sourceSha256=fingerprint)
            if PAIRED:
                duiye.put_new(folder,doc,columns=duiye.column_spec(args.columns))
            else:
                yiyue.put_new(folder,doc)
            appearance = rounds.read(folder/'appearance.json')
            rounds.write(folder/'appearance.json',dict(appearance,locale=args.lang))
        if history:
            from history import restore
            state = rounds.compose(folder)
            state['history'] = restore(history,state)
            rounds.save_review(folder,state)
        result = reply.load_project(folder)[0]
        brief = research.install(folder,result,args,prior)
        folder.rename(dest)
        return dict(id=result['id'], rows=len(result['rows']), added=len(records), path=str(dest),
                    translations=len(translations), history=result.get('history'), research=brief,
                    gaps=sum(not any(string(v['text']) for v in r['versions']) for r in result['rows']))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--original', nargs='+',required=True)
    parser.add_argument('--translations',nargs='+',help='Initial candidates for gaps only, one keyed JSON file or - per target')
    parser.add_argument('--history',type=Path,help='Read saved decisions from an older flat .yiyue directory')
    research.options(parser)
    parser.add_argument('--extend',type=Path)
    parser.add_argument('--columns',nargs=3)
    parser.add_argument('--target',help='Target language, independent of the UI, e.g. fr=Français')
    parser.add_argument('--lang',choices=['en','zh-CN','zh-TW'])
    try:
        print(rounds.encoded(prepare(parser.parse_args())).decode())
    except (ValueError,OSError,KeyError,TypeError,csv.Error) as exc:
        sys.exit(f'Intake: {exc}')
