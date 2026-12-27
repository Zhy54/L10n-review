"""Inspect source material, add evidence to a new copy, or read a project's review brief."""
import argparse
import csv
import json
import re
import sys
import tempfile
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

import reply
import rounds
from reply import require, string

FORMAT = 'review-research/1'
LIMIT = 8_000_000
NOTE_KINDS = ('product', 'context', 'style', 'constraint', 'issue', 'prompt')
TERM_FIELDS = {'aliases', 'source', 'translation', 'scope', 'meaning', 'context', 'side', 'keys', 'sources'}
SIDES = ('zh-CN', 'zh-TW')  # Storage slots. Display the configured column labels, never these as locale guesses.


def options(parser):
    parser.add_argument('--research', type=Path, help='Product, evidence sources and scoped findings as JSON')
    parser.add_argument('--terms', type=Path, help='Candidate glossary as UTF-8 CSV or JSON array')
    parser.add_argument('--memory', type=Path, help='Historical source and translation examples, JSON array')
    parser.add_argument('--previous-source', type=Path, help='Earlier source texts keyed by ID, for comparison')


def read_input(path):
    require(path.is_file() and path.stat().st_size <= LIMIT, f'Expected a file up to {LIMIT} bytes: {path}')
    return path.read_bytes()


def read_terms(path):
    if path.suffix.lower() != '.csv':
        return json.loads(read_input(path).decode('utf-8-sig'), object_pairs_hook=reply.object_fields)
    import io
    table = csv.DictReader(io.StringIO(read_input(path).decode('utf-8-sig'), newline=''), strict=True)
    names = table.fieldnames or []
    require(len(set(names)) == len(names) and 'source' in names and set(names) <= TERM_FIELDS,
            'CSV columns: source,translation,side,scope,meaning,context,keys,sources,aliases')
    result = []
    for n, row in enumerate(table, 2):
        require(None not in row and None not in row.values(), f'Bad column count in CSV record {n}')
        for key in ('sources','keys','aliases'):
            row[key] = [x.strip() for x in row.get(key,'').split('|') if x.strip()]
        if row.get('side'):
            require(row['side'] in ('1','2'), f'Bad side in CSV record {n}')
            row['side'] = int(row['side'])
        else:
            row.pop('side', None)
        result.append(row)
    return result


def fold(text):
    return ' '.join(unicodedata.normalize('NFKC', text).lower().split())


def matcher(word):
    word = fold(word)
    return re.compile((r'(?<![a-z0-9])' if re.match('[a-z0-9]', word) else '') +
                      re.escape(word) + (r'(?![a-z0-9])' if re.search('[a-z0-9]$', word) else ''))


def entries(doc):
    if 'joint' in doc:
        for e in doc['joint']['entries']:
            yield e['uid'], [doc['rows'][i] for i in e['indices']]
    else:
        for row in doc['rows']:
            yield row['id'], [row]


def slots(doc):
    return SIDES if 'joint' in doc else (doc.get('language') or 'und',)


def fields(obj, allowed, label):
    require(isinstance(obj,dict) and not set(obj).difference(allowed), 'Unexpected fields in '+label)


def strings(obj, names, required=(), limit=4000):
    for name in names:
        value = obj.get(name, '')
        require(isinstance(value,str) and len(value)<=limit and (name not in required or string(value)),
                f'Invalid or missing {name}')


def identifiers(obj, name, allowed):
    items = obj.get(name, [])
    require(isinstance(items,list) and all(string(x) and x in allowed for x in items)
            and len(items)==len(set(items)), f'Unknown or repeated {name} in {obj.get("title",obj.get("source","record"))}')


def validate(data, groups, count):
    fields(data, {'product','version','sources','notes','terms','memory','previous'}, 'report')
    strings(data, ('product','version'), limit=300)
    for field in ('sources','notes','terms'):
        require(isinstance(data[field],list) and len(data[field])<=5000, f'Invalid list: {field}')
    sources = set()
    for item in data['sources']:
        names = ('id','title','location','summary')
        fields(item, names, 'source')
        strings(item, names, names)
        key = item['id']
        require(re.fullmatch('[A-Za-z0-9_.-]{1,80}',key) and key not in sources,
                f'Invalid or repeated evidence ID: {key}')
        sources.add(key)
    for kind in ('notes','terms'):
        for item in data[kind]:
            is_term = kind == 'terms'
            fields(item, TERM_FIELDS if is_term else
                   {'kind','title','text','basis','side','keys','scope','sources'},kind)
            identifiers(item, 'sources', sources)
            identifiers(item, 'keys', groups)
            strings(item, ('scope',), limit=500)
            scope = item.get('scope','')
            if scope:
                require(any(k.startswith(scope) for k in groups)
                        and all(k.startswith(scope) for k in item.get('keys',[])), f'Unknown or inconsistent scope: {scope}')
            side = item.get('side', 1 if is_term and count==1 else 0)
            require(type(side) is int and (1 <= side <= count or (not is_term and 'side' not in item)),
                    f'Use a numeric target side between 1 and {count} for {kind}')
            if is_term:
                aliases = item.get('aliases',[])
                require(isinstance(aliases,list) and len(aliases)<=32 and all(string(x,160) for x in aliases)
                        and len({fold(x) for x in aliases})==len(aliases), 'Invalid or repeated aliases')
                strings(item, ('source','meaning','context','translation'), ('source',))
                require(string(item['source'],160) and (not item.get('translation') or string(item['translation'],300)),
                        'Use a source up to 160 characters and a translation up to 300')
            else:
                strings(item, ('title','text','basis','kind'), ('title','text','basis','kind'), 12000)
                require(item['kind'] in NOTE_KINDS and item['basis'] in ('observed','inferred','pending'),
                        'Invalid finding kind or basis')
                require(item['basis']!='observed' or item.get('sources'), 'Observed findings need sources')
    require(isinstance(data['memory'],list), 'Expected a translation memory array')
    for entry in data['memory']:
        fields(entry, {'source','translation','key','side','origin'}, 'translation memory')
        strings(entry, ('source','translation','key','origin'), ('source','translation','key','origin'), 30000)
        side = entry.get('side',1 if count==1 else None)
        require(type(side) is int and 1<=side<=count, 'Each historical example needs its target side')
    old = data['previous']
    require(isinstance(old,dict) and all(string(k) and isinstance(v,str) for k,v in old.items())
            and (not old or not groups.keys().isdisjoint(old)), 'No matching previous source IDs')
    require(len(rounds.encoded(data))<=LIMIT, 'Split the research materials into smaller projects')
    return data


def combine(args, groups, count, prior=None):
    data = prior or dict(sources=[], notes=[], terms=[], memory=[], previous={})
    if args.research:
        report = reply.parse(read_input(args.research))
        fields(report, {'product','version','sources','notes','terms'}, 'report')
        require(report and any(report.get(k) for k in ('sources','notes','terms')), 'Empty research report')
        for name in ('product','version'):
            if name in report:
                require(name not in data or data[name]==report[name], 'Conflicting '+name)
                data[name]=report[name]
        for name in ('sources','notes','terms'):
            items = report.get(name,[])
            require(isinstance(items,list), f'Expected {name} array')
            data[name].extend(items)
    if args.terms:
        terms = read_terms(args.terms)
        require(isinstance(terms,list) and terms, 'Expected a nonempty term array')
        data['terms'].extend(terms)
    if args.memory:
        examples = json.loads(read_input(args.memory).decode('utf-8-sig'), object_pairs_hook=reply.object_fields)
        require(isinstance(examples,list) and examples, 'Expected nonempty historical examples')
        data['memory'].extend(examples)
    if args.previous_source:
        previous = reply.parse(read_input(args.previous_source))
        require(previous and not groups.keys().isdisjoint(previous), 'No matching previous source IDs')
        for key, text in previous.items():
            require(data['previous'].setdefault(key,text)==text, f'Conflicting previous source: {key}')
    # Exact repeats are idempotent. Distinct readings stay available for comparison.
    for name in ('sources','notes','terms','memory'):
        unique = {json.dumps(x,sort_keys=True,ensure_ascii=False):x for x in data[name]}
        data[name]=list(unique.values())
    return validate(data, groups, count)


def original(row):
    base = row['versions'][0]
    return base['text'] if base.get('kind')=='reference' else None


def binding(groups):
    return rounds.digest(rounds.encoded([[key, rows[0]['en'], [original(r) for r in rows]]
                                         for key,rows in groups.items()]))


def saved(folder, doc):
    cfg = rounds.read(folder/'project.json')
    path = folder/'research.json'
    if 'researchSha256' not in cfg and not path.exists():
        return None
    raw = read_input(reply.public_file(folder, 'research.json'))
    require(rounds.digest(raw)==cfg.get('researchSha256'), 'Research file changed or belongs to another copy')
    stored = reply.parse(raw)
    groups = dict(entries(doc))
    require(stored['format']==FORMAT and stored['projectId']==doc['id'] and stored['binding']==binding(groups),
            'Research belongs to a different project or source revision')
    return validate(stored['materials'], groups, len(slots(doc)))


def term_key(t):
    return fold(t['source']), t.get('scope','')


def book_index(doc, create=False):
    result = {}
    for lang in slots(doc):
        book = next((b for b in doc.get('glossaries',[]) if b['projectId']==doc['id'] and b['language']==lang),None)
        if book is None and create:
            book = dict(projectId=doc['id'], language=lang, terms=[])
            doc.setdefault('glossaries',[]).append(book)
        result[lang] = book['terms'] if book else []
    return result


def import_terms(doc, data, groups):
    # Never turn a proposal into a vote, comment, or owner decision. Keep existing wording and history.
    if not data['terms']:
        return 0
    books = book_index(doc, True)
    index = {lang:{term_key(t):t for t in terms} for lang,terms in books.items()}
    ids = {lang:{t['id'] for t in items} for lang,items in books.items()}
    added = 0
    for t in data['terms']:
        side = t.get('side',1)-1
        lang = slots(doc)[side]
        key = term_key(t)
        uid = 'pre:'+rounds.digest(rounds.encoded([doc['id'],lang,*key]))[:24]
        existing = index[lang].get(key)
        keys = [groups[k][side]['id'] for k in t.get('keys',[])]
        if existing:
            if existing.get('id')==uid and not existing.get('history'):
                existing['keys']=list(dict.fromkeys(existing.get('keys',[])+keys))
                existing['aliases']=list(dict.fromkeys(existing.get('aliases',[])+t.get('aliases',[])))
            continue
        if uid in ids[lang]:
            continue  # The owner renamed this imported term.
        item = {k:t.get(k,'') for k in ('source','translation','meaning','context','scope')}
        item.update(id=uid, keys=keys, status='open', history=[], comments=[], checks=[], refs=[])
        item.update(aliases=t.get('aliases',[]), importedFrom=dict(source=t['source'],scope=key[1]))
        books[lang].append(item)
        ids[lang].add(uid)
        index[lang][key]=item
        added+=1
    return added


PLACEHOLDER = re.compile(r'\{\{\s*[\w.-]+\s*\}\}|\$\{[\w.-]+\}|\{[\w.-]+(?::[^{}]+)?\}|%(?:\d+\$|\([^)]+\))?[-+0-9.]*[sdifouxX]|%\d+')
WORDS = re.compile(r"[A-Za-zÀ-ž][\w'’-]*|[\u3400-\u9fff]{2,10}|[^\W\d_]{2,}",re.UNICODE)
SKIP = set('a an or on in the to and are with you from at of is be this for by as if it your can not will was do'.split())


def phrases(groups):
    counts = Counter()
    labels = {}
    for key, rows in groups.items():
        found=set()
        for part in re.split(r'[,.;:!?\n/()[\]，。！？]', PLACEHOLDER.sub(' ',rows[0]['en'])):
            words = WORDS.findall(part)
            for i, word in enumerate(words):
                if fold(word) in SKIP:
                    continue
                for width in range(1,min(3,len(words)-i)+1):
                    phrase = ' '.join(words[i:i+width])
                    k = fold(phrase)
                    if 2<=len(k)<=80 and fold(words[i+width-1]) not in SKIP:
                        labels.setdefault(k, phrase)
                        found.add(k)
        counts.update(sorted(found))
    return [dict(source=labels[k],count=n) for k,n in counts.most_common(50) if n>=2]


def phrase_examples(frequent, data, groups):
    # Show complete, attested translations only. Never infer a single word's translation
    # by treating the translation of a whole sentence as its equivalent.
    lookup = {fold(x['source']):i for i,x in enumerate(frequent)}
    uses = [Counter() for _ in frequent]
    for key,rows in groups.items():
        i = lookup.get(fold(rows[0]['en']))
        if i is None:
            continue
        for side,row in enumerate(rows,1):
            text = original(row)
            if text and text.strip() and string(text,300):
                uses[i][side,'original',text]+=1
    for entry in data.get('memory',[]):
        i = lookup.get(fold(entry['source']))
        if i is not None and string(entry['translation'],300):
            uses[i][entry.get('side',1),'past',entry['translation']]+=1
    return [[dict(side=s,kind=k,translation=text,count=n) for (s,k,text),n in counts.most_common(30)]
            for counts in uses]


def applies(item, key, side):
    return (item.get('side', side)==side and key.startswith(item.get('scope','')) and
            (not item.get('keys') or key in item['keys']))


def raw_terms(data, groups, count):
    for t in data['terms']:
        side = t.get('side',1)
        yield side, dict(t, keys=[groups[k][side-1]['id'] for k in t.get('keys',[])])


def analyse(data, groups, count, terms):
    """Signals only. Compare references, never treat initial candidates or owner decisions as the original."""
    old = data.get('previous',{})
    by_side = [dict(side=i+1, original=0, missing=0, unclassified=0) for i in range(count)]
    memory = defaultdict(list)
    for n, example in enumerate(data.get('memory',[])):
        memory[example.get('side',1),example['source']].append(n)
    sources = defaultdict(list)
    flags = defaultdict(list)
    totals = Counter()
    text = {k:fold(rows[0]['en']) for k,rows in groups.items()}
    def flag(row, code, **extra):
        flags[row['id']].append(dict(kind=code, **extra))
        totals[code] += 1
    for key, rows in groups.items():
        source = rows[0]['en']
        tokens = Counter(PLACEHOLDER.findall(source))
        for side, row in enumerate(rows,1):
            ref = original(row)
            counts = by_side[side-1]
            if key in old and old[key]!=source:
                flag(row,'changed',previous=old[key])
            if ref is None:
                counts['unclassified']+=1
            elif not ref.strip():
                counts['missing']+=1
            else:
                counts['original']+=1
                sources[side,source].append((row,ref))
                past = memory.get((side,source))
                if past and not any(data['memory'][n]['translation']==ref for n in past):
                    flag(row,'history')
                if tokens != Counter(PLACEHOLDER.findall(ref)):
                    flag(row,'placeholder')
                if source.count('\n')!=ref.count('\n'):
                    flag(row,'breaks')
                if source.strip()==ref.strip() and any(c.isalpha() for c in ref):
                    flag(row,'identical')
    variants = []
    for records in sources.values():
        if len(set(ref for _,ref in records))>1:
            idx = len(variants)
            variants.append([r['id'] for r,_ in records])
            for row,_ in records:
                flag(row,'variants',group=idx)
    hits = []
    for side, term in terms:
        patterns = [matcher(x) for x in [term['source'],*term.get('aliases',[])]]
        explicit = set(term.get('keys',[]))
        excluded = {c['row'] for c in term.get('checks',[]) if c.get('excluded')}
        found = []
        translation = fold(term.get('translation',''))
        for key, rows in groups.items():
            row = rows[side-1]
            if not key.startswith(term.get('scope','')) or row['id'] in excluded:
                continue
            if row['id'] not in explicit and not any(rex.search(text[key]) for rex in patterns):
                continue
            found.append(row['id'])
            ref = original(row)
            if translation and ref and ref.strip():
                banned = term.get('status')=='banned'
                if (translation in fold(ref)) == banned:
                    flag(row,'banned' if banned else 'term',source=term['source'],translation=term['translation'])
        hits.append(dict(source=term['source'],side=side,scope=term.get('scope',''),rows=found))
    frequent = phrases(groups)
    return dict(entries=len(groups), coverage=by_side, counts=dict(totals), flags=dict(flags),
                variants=variants, frequent=frequent, phraseExamples=phrase_examples(frequent,data,groups), termHits=hits,
                unmatched=[dict(source=h['source'],scope=h['scope'],side=h['side']) for h in hits if not h['rows']],
                compared=len(groups.keys() & old.keys()), removed=sorted(old.keys()-groups.keys()) if old else [])


def ui_data(folder, doc):
    # Send the immutable report once with the initial state. Term checks are live in the browser.
    unavailable = False
    try:
        data = saved(folder,doc) or {}
    except (ValueError,KeyError,TypeError,OSError):
        # Never present unverified evidence, but keep the manuscript and saved decisions accessible.
        data = {}
        unavailable = True
    scan = analyse(data,dict(entries(doc)),len(slots(doc)),())
    return dict(report={k:v for k,v in data.items() if k!='previous'}, scan=scan, unavailable=unavailable)


def summary(data, scan, added):
    return dict(entries=scan['entries'], coverage=scan['coverage'], counts=scan['counts'],
                sources=len(data['sources']), notes=len(data['notes']), proposals=len(data['terms']),
                memory=len(data['memory']), newTerms=added, unmatched=len(scan['unmatched']), compared=scan['compared'], removed=len(scan['removed']))


def effective(doc):
    for n, book in enumerate(book_index(doc).values(),1):
        for t in book:
            yield n,t


def install(folder, doc, args, prior=None):
    groups = dict(entries(doc))
    if not (folder/'research.md').exists():
        (folder/'research.md').write_bytes((Path(__file__).resolve().parents[1]/'references/research.md').read_bytes())
    count = len(slots(doc))
    data = combine(args,groups,count,prior)
    added = import_terms(doc,data,groups)
    if data['terms']:
        state = rounds.read(folder/'reviews.json')
        state['glossaries'] = doc['glossaries']
        rounds.write(folder/'reviews.json',state)
    if any(data.values()):
        record = dict(format=FORMAT,projectId=doc['id'],binding=binding(groups),materials=data)
        require(len(rounds.encoded(record))<=LIMIT, 'Research materials exceed project limit')
        path = folder/'research.json'
        rounds.write(path,record)
        cfg = rounds.read(folder/'project.json')
        cfg['researchSha256'] = rounds.digest(path.read_bytes())
        rounds.write(folder/'project.json',cfg)
        require(saved(folder,doc)==data, 'Research read-back mismatch')
    scan = analyse(data,groups,count,effective(doc))
    require(len(rounds.encoded(doc))<=(22000000 if count==2 else 12000000), 'Split into smaller projects')
    return summary(data,scan,added)


def attach(args):
    import intake
    src = args.project.resolve()
    dest = args.output.absolute()
    require(args.research or args.terms or args.memory or args.previous_source, 'Supply new research, terms or a previous source')
    require(src.is_dir() and src.suffix==dest.suffix and dest.suffix==('.duiye' if intake.PAIRED else '.yiyue')
            and not dest.exists() and not dest.resolve().is_relative_to(src), 'Choose a separate new matching project')
    with tempfile.TemporaryDirectory(dir=dest.parent) as directory:
        folder = Path(directory).resolve()/dest.name
        intake.snapshot(src,folder)
        doc = reply.load_project(folder)[0]
        require(('joint' in doc)==intake.PAIRED, 'Wrong plugin for project')
        result = install(folder,doc,args,saved(folder,doc))
        require(doc==reply.load_project(folder)[0], 'Unexpected changes while attaching evidence')
        folder.rename(dest)
    return dict(id=doc['id'],path=str(dest),research=result)


def scan_input(args):
    import intake
    count = 2 if intake.PAIRED else 1
    require(len(args.original)==count,'Supply one original file or - for each target')
    groups = {}
    for item, texts in intake.originals(args.source,args.original):
        key = item['key']
        groups[key] = [dict(id=key+('@'+SIDES[i] if count==2 else ''), en=item['source'],
                           versions=[dict(kind='reference',text=t)]) for i,t in enumerate(texts)]
    data = combine(args,groups,count)
    result = analyse(data,groups,count,raw_terms(data,groups,count))
    result['notesByRow'] = {r['id']:[n for n,x in enumerate(data['notes']) if applies(x,k,side)]
                            for k,rows in groups.items() for side,r in enumerate(rows,1)} if data['notes'] else {}
    result['report'] = {k:v for k,v in data.items() if k!='previous'}
    return result


def show(args):
    folder = args.project.resolve()
    doc, index, *_ = reply.load_project(folder)
    cfg = rounds.read(folder/'project.json')
    groups = dict(entries(doc))
    data = saved(folder,doc) or dict(notes=[],sources=[],terms=[])
    scan = analyse(data,groups,len(slots(doc)),effective(doc))
    result = dict(id=doc['id'], columns=cfg.get('columns',[]), language=doc.get('language','und'),
                  targetLabel=doc.get('targetLabel',''),
                  report={k:v for k,v in data.items() if k!='previous'})
    terms = [dict(side=n,aliases=t.get('aliases',[]),importedFrom=t.get('importedFrom'),**{k:t.get(k,'') for k in ('source','translation','scope','meaning','context','status','id')})
             for n,t in effective(doc)]
    prompts = [x for x in doc.get('translationPrompts',[]) if not x.get('disabled')]
    if args.summary:
        return dict(id=doc['id'],columns=result['columns'],language=result['language'],targetLabel=result['targetLabel'],
                    product=data.get('product',''),version=data.get('version',''),
                    coverage=scan['coverage'],counts=scan['counts'],unmatched=scan['unmatched'],
                    compared=scan['compared'], sources=len(data['sources']),notes=len(data['notes']),
                    memory=len(data.get('memory',[])),projectPrompts=len(prompts),
                    glossary=[dict(side=n+1,terms=len(book),status=dict(Counter(t['status'] for t in book)))
                              for n,book in enumerate(book_index(doc).values())])
    if args.row is None:
        return dict(result,scan=scan,glossary=terms,projectPrompts=prompts)
    require(args.row in index, 'Unknown row ID. Use reply.py PROJECT --index.')
    key, side, row = next((k,i,r) for k,rows in groups.items() for i,r in enumerate(rows,1) if r['id']==args.row)
    result['report']['memory']=[x for x in data.get('memory',[]) if x.get('side',1)==side and
                                (x['source']==row['en'] or x['key']==key)]
    result['report']['notes']=[x for x in data['notes'] if applies(x,key,side)]
    matches = [t for t,hit in zip(terms,scan['termHits']) if args.row in hit['rows']]
    relevant = {term_key(t) for t in matches}
    relevant.update(term_key(t['importedFrom']) for t in matches if t.get('importedFrom'))
    result['report']['terms']=[t for t in data['terms'] if t.get('side',1)==side and term_key(t) in relevant]
    flags = scan['flags'].get(args.row,[])
    variants = [dict(id=rid,original=original(index[rid])) for x in flags if x['kind']=='variants'
                for rid in scan['variants'][x['group']]]
    def version_text(vid):
        return next((v['text'] for v in row['versions'] if v['id']==vid),None)
    return dict(result,row=args.row,key=key,side=side,source=row['en'],original=original(row),
                initialTranslation=version_text(row.get('initialTranslation')),
                selected=row.get('selected'),selectedText=version_text(row.get('selected')),
                approved=row.get('approved'),approvedText=version_text(row.get('approved')),
                projectPrompts=[x for x in prompts if applies(x,key,side)],
                glossary=matches,flags=flags,variants=variants)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    commands = p.add_subparsers(dest='mode',required=True)
    scan = commands.add_parser('scan', help='Check original translations before drafting')
    scan.add_argument('source',type=Path)
    scan.add_argument('--original',nargs='+',required=True)
    scan.add_argument('--out',type=Path,help='Write the full scan to a new file')
    options(scan)
    add = commands.add_parser('attach', help='Add evidence to a separate copy of a closed project')
    add.add_argument('project',type=Path)
    add.add_argument('output',type=Path)
    options(add)
    view = commands.add_parser('show',help='Read the integrated report and current glossary')
    view.add_argument('project',type=Path)
    detail = view.add_mutually_exclusive_group()
    detail.add_argument('--summary',action='store_true',help='Coverage, findings, current term counts and unmatched terms')
    detail.add_argument('--row', help='Exact review row ID')
    args = p.parse_args()
    if args.mode=='scan':
        result = scan_input(args)
        if args.out:
            with args.out.open('xb') as file:
                file.write(rounds.encoded(result))
            result = dict(path=str(args.out),**summary(result['report'],result,0))
    else:
        result = attach(args) if args.mode=='attach' else show(args)
    print(rounds.encoded(result).decode('utf-8'))


if __name__ == '__main__':
    try:
        main()
    except (OSError,KeyError,ValueError,TypeError,csv.Error) as exc:
        sys.exit(f'Research: {exc}')

