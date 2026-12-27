"""Restore existing decisions from a saved, legacy flat YiYue project into a new book."""
from pathlib import Path

from reply import parse, public_file, require, string
from rounds import digest


def restore_row(row, old):
    key = row['id']
    require(old['en'] == row['en'], f'Source changed: {key}')
    versions = row['versions']
    base = versions[0]
    require(not row.get('initialTranslation'), f'Remove already reviewed key from --translations: {key}')
    ids = {}
    copies = []
    for item in old['versions']:
        vid = item['id']
        require(string(vid) and vid not in ids and isinstance(item['text'], str)
                and string(item.get('name')), f'Invalid legacy version: {key}')
        # Only the unchanged original can reuse the new reference slot.
        if item['text'] == base['text'] and not item.get('from') and 'v1' not in ids.values():
            target = base
            for field in ('vote','doubt','request','displayName'):
                if field in item:
                    target[field] = item[field]
        else:
            require(string(item['text']), f'Empty legacy candidate: {key}')
            target = dict(item, id=f'v{len(versions)+1}', kind='revision')
            versions.append(target)
            copies.append(target)
        ids[vid] = target['id']

    def remap(vid):
        require(vid in ids, f'Unresolved legacy version {vid} on {key}')
        return ids[vid]

    for version in copies:
        if version.get('from'):
            version['from'] = remap(version['from'])
    for note in old.get('comments', []):
        require(string(note.get('text')), f'Empty legacy comment: {key}')
        copy = dict(note)
        if copy.get('target'):
            copy['target'] = remap(copy['target'])
        row['comments'].append(copy)
    for field in ('approved','selected','codexRecommended','codexDoubt','codexDoubtAlternative'):
        if old.get(field) is not None and old[field] != '':
            row[field] = remap(old[field])
    require(ids, f'No versions in legacy row: {key}')
    if row['approved']:
        require(any(v['id']==row['approved'] and string(v['text']) for v in versions),
                f'Empty approved text: {key}')
        if not old.get('selected'):
            row['selected'] = row['approved']
    for field in ('request','doubt','tags','vote'):
        if field in old:
            row[field] = old[field]
    row['historyIds'] = ids


def restore(folder, doc):
    folder = Path(folder).resolve()
    require(folder.suffix=='.yiyue' and doc['format']=='yiyue/1', 'Expected a legacy .yiyue project')
    cfg = parse(public_file(folder,'project.json').read_bytes())
    require('storage' not in cfg and cfg.get('reviews')=='reviews.json' and cfg.get('replies')=='replies.json',
            'Only flat legacy projects. For current projects resume or use --extend.')
    file = public_file(folder,'reviews.json')
    raw = file.read_bytes()
    old = parse(raw)
    require(old.get('format')=='yiyue/1' and string(old.get('id')) and old['id']==cfg.get('id')
            and old.get('sourceSha256')==cfg.get('sourceSha256') and old.get('rows'),
            'Legacy project mismatch')
    require(not old.get('participants'), 'Named participants require the original project')
    index = {r['id']:r for r in doc['rows']}
    seen = set()
    count = approved = comments = 0
    for row in old['rows']:
        key = row['id']
        require(string(key) and key not in seen, f'Duplicate legacy ID: {key}')
        seen.add(key)
        # Do not re-import unreviewed suggestions or stale unread flags.
        if not (row.get('approved') or row.get('comments') or row.get('request') or row.get('doubt')
                or any(v.get('from') or v.get('vote') or v.get('request') or v.get('doubt')
                       for v in row['versions'])):
            continue
        require(key in index, f'Missing reviewed key: {key}')
        restore_row(index[key],row)
        count += 1
        approved += int(bool(row.get('approved')))
        comments += len(row.get('comments', []))
    require(file.read_bytes()==raw, 'Legacy review changed. Retry with a saved copy.')
    return dict(project=old['id'],sha256=digest(raw),restored=count,approved=approved,comments=comments)
