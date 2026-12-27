"""Inspect public records or check and append a named assistant batch. Standard library only."""
import argparse
from collections import Counter
import json
import os
from pathlib import Path
import re
import sys
import tempfile

FORMAT = 'yiyue/reply-1'
DOCUMENTS = ('yiyue/1', 'duiye/1')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def object_fields(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, f'Duplicate JSON field: {key}')
        result[key] = value
    return result


def parse(raw):
    obj = json.loads(raw.decode('utf-8-sig'), object_pairs_hook=object_fields)
    require(isinstance(obj, dict), 'Expected a JSON object')
    json.dumps(obj, ensure_ascii=False, allow_nan=False).encode('utf-8')
    return obj


def public_file(folder, name):
    path = folder / name
    require(path.resolve() == path and path.is_file(), f'Expected regular project file {name}')
    return path


def load_project(folder):
    cfg = parse(public_file(folder, 'project.json').read_bytes())
    require(cfg.get('reviews') == 'reviews.json' and cfg.get('replies') == 'replies.json',
            'Unexpected public file names')
    require(cfg.get('storage')==3, 'This version needs a new project folder. Please import a separate copy.')
    from rounds import compose
    doc = compose(Path(folder).resolve())
    require(doc.get('id') and doc['id'] == cfg.get('id'), 'Project and review IDs differ')
    require(doc.get('format') in DOCUMENTS and doc['format'] == cfg.get('format', 'yiyue/1'),
            'Unsupported project format. Use the matching tool.')
    require(doc.get('rows') and isinstance(doc['rows'], list), 'No rows')
    index = {r['id']: r for r in doc['rows']}
    require(len(index) == len(doc['rows']), 'Duplicate row ID')
    if doc['format'] == 'duiye/1':
        pairs = doc['joint']['entries']
        require(len(pairs) * 2 == len(index), 'Missing paired row')
        for i, entry in enumerate(pairs):
            require(entry['indices'] == [2*i, 2*i+1], 'Invalid pair indices')
            for row, lang in zip(doc['rows'][2*i:2*i+2], ('zh-CN', 'zh-TW')):
                require(row['id'] == entry['uid'] + '@' + lang and row['language'] == lang
                        and row['en'] == entry['en'], 'Mismatched paired row')
    path = public_file(folder, 'replies.json')
    before = path.read_bytes()
    log = parse(before)
    envelope(log, doc['id'])
    return doc, index, path, before, log


def envelope(batch, project):
    require(batch.get('format') == FORMAT and batch.get('id') == project and
            isinstance(batch.get('replies'), list), 'Expected yiyue/reply-1 for this project')


def string(s, limit=None):
    return isinstance(s, str) and bool(s.strip()) and (limit is None or len(s.encode('utf-16-le')) <= limit * 2)


def person_id(key):
    return isinstance(key, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,79}', key) and key not in ('owner', 'legacy')


def register(people, author):
    require(isinstance(author, dict) and person_id(author.get('id')) and string(author.get('name'), 48)
            and author.get('type') in ('assistant', 'human'), 'Invalid author')
    key = author['id']
    require(all(isinstance(author.get(k, ''), str) and len(author.get(k, '').encode('utf-16-le')) <= 200
                for k in ('role', 'model', 'provider')), 'Invalid author metadata')
    require(people.setdefault(key, author['type']) == author['type'], 'Participant type changed')


def validate(x, rows, people, new):
    require(isinstance(x, dict) and x.get('id') in rows and string(x.get('text')), 'Unknown row or missing text')
    if 'author' in x:
        register(people, x['author'])
    author = x.get('authorId', x.get('author', {}).get('id'))
    if 'authorId' in x:
        require(person_id(author) and author in people and x.get('author', {}).get('id', author) == author,
                'Unknown or conflicting authorId')
    if new:
        fields = {'id', 'author', 'authorId', 'eventId', 'text', 'target', 'candidate', 'displayName',
                  'recommended', 'doubtTarget', 'withdrawDoubt', 'withdrawRecommendation',
                  'at', 'vote', 'request', 'doubt', 'term'}
        require(not (set(x) - fields), f'Unexpected fields: {sorted(set(x) - fields)}')
        require(people.get(author) == 'assistant' and string(x.get('eventId'), 160),
                'Supply an assistant author or registered authorId and a stable eventId')
        require(not (x.get('target') and 'candidate' in x), 'Choose target or candidate')
    if 'eventId' in x:
        require(string(x['eventId'], 160), 'Invalid eventId')
    if 'by' in x:
        require(string(x['by']) and x['by'] != '我', 'Invalid signature')
    versions = {v['id'] for v in rows[x['id']]['versions']}
    for k in ('target', 'doubtTarget', 'withdrawDoubt', 'withdrawRecommendation'):
        if k not in x or (k == 'target' and x[k] in ('', None)) or (k == 'doubtTarget' and x[k] is None):
            continue
        require(string(x[k]) and x[k] in versions, f'{k} must be an existing version ID')
    if 'candidate' in x and (new or x['candidate'] is not None):
        require(string(x['candidate']), 'Empty candidate')
    for k in ('displayName', 'candidateName', 'name'):
        if k in x and x[k] is not None:
            require(x.get('candidate') and string(x[k], 40), 'Invalid candidate display name')
    for k in ('recommended', 'request', 'doubt'):
        if k in x:
            require(type(x[k]) is bool, f'{k} must be a boolean')
    if 'vote' in x:
        require(type(x['vote']) is int and x['vote'] in (-1, 0, 1), 'Invalid vote')
    if x.get('recommended') or 'vote' in x:
        require(x.get('candidate') or x.get('target'), 'Recommendation or vote requires a version')
    require(isinstance(x.get('at', ''), str), 'Invalid timestamp')
    if 'term' in x:
        t = x['term']
        require(author and isinstance(t, dict) and string(t.get('source'), 160)
                and t.get('kind') in ('suggest', 'comment', 'question')
                and all(isinstance(t.get(k, ''), str) for k in ('translation', 'meaning', 'scope')), 'Invalid term')
    return (x['id'], author, x.get('eventId'))


def additions(doc, rows, log, batch):
    people = {p['id']: p['type'] for p in doc.get('participants', [])}
    for p in log.get('participants', []):
        register(people, p)
    events = {}
    pending = []
    for new, group in ((False, log['replies']), (True, batch['replies'])):
        for n, x in enumerate(group, 1):
            try:
                key = validate(x, rows, people, new)
                if key[1] and key[2]:
                    if key in events:
                        require(events[key] == x, 'eventId reused with different content')
                        continue
                    events[key] = x
                if new:
                    require(not any(c.get('authorId') == key[1] and c.get('eventId') == 'id:' + key[2]
                                    for c in rows[key[0]].get('comments', [])),
                            'Already received outside this log. Check project history.')
                    pending.append(x)
            except (ValueError, TypeError, KeyError) as exc:
                raise ValueError(f'{"Batch" if new else "Log"} record {n}: {exc}') from exc
    return pending


def append(path, before, log, pending):
    log['replies'].extend(pending)
    payload = (json.dumps(log, indent=2, ensure_ascii=False, allow_nan=False) + '\n').encode()
    lock = path.with_name('.reply.lock')
    with lock.open('xb'):
        pass
    temp = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
            temp = Path(f.name)
            f.write(payload)
            f.flush()
            os.fsync(f.fileno())
        require(parse(temp.read_bytes()) == log, 'Could not verify temporary file')
        require(not path.is_symlink() and path.read_bytes() == before, 'Log changed. Recheck and retry.')
        os.replace(temp, path)
        require(path.read_bytes() == payload, 'File changed after write. Inspect log before retrying.')
    finally:
        if temp is not None:
            temp.unlink(missing_ok=True)
        lock.unlink(missing_ok=True)


def diagnostics(events):
    counts = Counter(' '.join(x['text'].split()) for x in events)
    repeated = max(counts.values(),default=0)
    recommended = sum(x.get('recommended') is True for x in events)
    warnings = []
    if repeated >= 3:
        warnings.append('Repeated reasons. Check for boilerplate and import routine new translations with --translations.')
    if len(events) >= 3 and recommended == len(events):
        warnings.append('Every event recommends a version. Check that each recommendation is deliberate.')
    return dict(distinctReasons=len(counts),maxIdentical=repeated,recommended=recommended,warnings=warnings)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('project', type=Path)
    ap.add_argument('batch', type=Path, nargs='?', help='New events only, as a UTF-8 yiyue/reply-1 object')
    ap.add_argument('--index', action='store_true', help='List exact row IDs, version IDs and saved approvals')
    ap.add_argument('--row', action='append', help='Inspect an exact row ID. Repeat for multiple rows.')
    ap.add_argument('--apply', action='store_true', help='Append after validation. Default is read-only.')
    args = ap.parse_args()
    if args.index and (args.row or args.batch or args.apply):
        ap.error('Use --index alone with the project directory')
    if (args.apply and not args.batch) or (args.row and args.batch):
        ap.error('Use --row for inspection or BATCH [--apply] for replies')
    folder = args.project.absolute().resolve()
    doc, rows, path, before, log = load_project(folder)
    result = dict(id=doc['id'], format=doc['format'], rows=len(rows), logged=len(log['replies']))
    if args.batch:
        source = args.batch.absolute().resolve()
        require(source.parent != folder or source.name.lower() not in
                ('progress.private.json', 'reviews.json', 'project.json', 'replies.json', 'appearance.json','owner.json','comments.json','manuscript.json'),
                'Use a separate batch file')
        batch = parse(source.read_bytes())
        envelope(batch, doc['id'])
        require(batch['replies'] and set(batch) == {'id', 'format', 'replies'}, 'Use id, format and nonempty replies')
        pending = additions(doc, rows, log, batch)
        result['batch'] = diagnostics(batch['replies'])
        if args.apply and pending:
            append(path, before, log, pending)
        result.update(new=len(pending), appended=len(pending) if args.apply else 0,
                      mode='log only' if args.apply else 'check only')
    elif args.index:
        result['index'] = [dict(id=k, versions=[v['id'] for v in row['versions']],
                                approved=row.get('approved')) for k,row in rows.items()]
        if 'joint' in doc:
            result['columns'] = parse(public_file(folder,'project.json').read_bytes()).get('columns')
            for pair in doc['joint']['entries']:
                for side,i in enumerate(pair['indices'],1):
                    result['index'][i].update(key=pair['key'],side=side)
    elif args.row:
        result.update(records=[rows[k] for k in args.row], participants=doc.get('participants', []),
                      events=[x for x in log['replies'] if x['id'] in args.row])
    else:
        result['log'] = diagnostics(log['replies'])
        result['approved'] = sum(bool(r.get('approved')) for r in rows.values())
        result['untranslated'] = sum(not any(string(t['text']) for t in r['versions']) for r in rows.values())
        result['emptyFresh'] = sum(bool(r.get('fresh')) and not r['comments'] for r in rows.values())
        received = {(r['id'],c.get('authorId'),c.get('eventId')) for r in rows.values() for c in r['comments']}
        result['receivedNamed'] = sum((x['id'],x.get('authorId') or x.get('author',{}).get('id'),
                                       'id:'+x['eventId']) in received for x in log['replies'] if x.get('eventId'))
        result.update(sections=len(doc['sections']), first=doc['rows'][0]['id'], last=doc['rows'][-1]['id'])
    print(json.dumps(result, ensure_ascii=False))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError) as exc:
        sys.exit(f'Reply: {exc}')
