"""Review storage and session-scoped task handoff. No command interpreter."""
import copy
import hashlib
import json
import os
import re
import secrets
import tempfile
from datetime import datetime, timezone
from pathlib import Path


def stamp():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def encoded(value):
    return (json.dumps(value, ensure_ascii=False, indent=2)+'\n').encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def safe(p):
    if p.is_symlink() or p.resolve() != p:
        raise ValueError('Unsafe path')
    return p


def read(p):
    return json.loads(safe(p).read_bytes())


def write(p, obj):
    raw = encoded(obj)
    safe(p)
    if p.exists() and p.read_bytes() == raw:
        return
    with tempfile.NamedTemporaryFile(dir=p.parent, delete=False) as f:
        f.write(raw)
        f.flush()
        os.fsync(f.fileno())
    try:
        os.replace(f.name, p)
    finally:
        Path(f.name).unlink(missing_ok=True)


def slots(doc):
    for row in doc['rows']:
        yield 'row:'+row['id'], row, 'comments'
    for entry in doc.get('joint', {}).get('entries', []):
        yield 'pair:'+entry['uid'], entry, 'notes'


def initialize(folder, doc):
    folder = folder.resolve()
    cfg = read(folder/'project.json')
    cfg.update(storage=3, userReview='user-review', manuscript='manuscript.json', comments='comments.json')
    write(folder/'project.json', cfg)
    write(folder/'manuscript.json', doc)
    (folder/'user-review').mkdir()
    (folder/'rounds').mkdir()
    save_review(folder, doc)


def save_review(folder, doc):
    state = copy.deepcopy(doc)
    comments = {}
    for key, row, field in slots(state):
        others = [n for n in row.pop(field, []) if not n.get('ownerRef')]
        if others:
            comments[key] = others
    for row in state['rows']:
        row.pop('en')
    write(folder/'comments.json', comments)
    write(folder/'reviews.json', state)


def journals(folder):
    return sorted(p for p in safe(folder/'user-review').glob('*.json')
                  if re.fullmatch(r'\d{8}T\d{6}\.\d{6}Z\.json',p.name))


def archives(folder):
    return [p for p in journals(folder) if p.with_suffix('.sha256').exists()]


def verified(path):
    raw=safe(path).read_bytes()
    checksum=safe(path.with_suffix('.sha256'))
    if checksum.read_text('ascii').strip()!=digest(raw)+'  '+path.name:
        raise ValueError('Archive checksum mismatch')
    data=json.loads(raw)
    if (data.get('startedAt') != path.stem or not data.get('sealedAt')
            or type(data.get('round')) is not int
            or type(data.get('allowTaskExtraction')) is not bool
            or not isinstance(data.get('comments'),list)):
        raise ValueError('Invalid sealed review')
    return raw


def compose(folder, active=()):
    doc = read(folder/'reviews.json')
    original = read(folder/'manuscript.json')
    if doc['id'] != original['id']:
        raise ValueError('Manuscript mismatch')
    for row, src in zip(doc['rows'], original['rows'], strict=True):
        if row['id'] != src['id']:
            raise ValueError('Row mismatch')
        row['en'] = src['en']
    comments = read(folder/'comments.json')
    piles = {}
    for key, row, field in slots(doc):
        row[field] = piles[key] = comments.get(key, [])
        for note in row[field]:
            note.pop('ownerRef', None)
    def attach(items):
        for item in items:
            for ref in item['refs']:
                if ref in piles:
                    piles[ref].append(dict(item['note'], ownerRef=item['id']))
    for p in archives(folder):
        try:
            records=json.loads(verified(p))['comments']
        except (ValueError,OSError):
            continue
        attach(records)
    attach(active)
    for pile in piles.values():
        pile.sort(key=lambda n:n.get('at') or '')
    return doc


def label(s):
    if not isinstance(s,str) or not s.strip() or len(s)>12000:
        raise ValueError('Invalid text')
    return s.strip()


class Session:
    def __init__(self, folder, offline=False):
        self.folder = folder
        self.project = read(folder/'project.json')['id']
        self.directory = safe(folder/'rounds')
        self.active = []
        self.seals = {}
        self.permissions = {}
        self.secret = secrets.token_hex(24)
        self.closed = False
        self.resolved = folder/'recovered.json'
        self.done = read(self.resolved) if self.resolved.exists() else []
        self.fixed = {}
        self.bad = []
        self.paths = {}
        self.numbers = set()
        self.frozen = set()
        for path in journals(folder):
            try:
                if path.with_suffix('.sha256').exists():
                    raw=verified(path)
                    record=json.loads(raw)
                    n=record['round']
                    if record.get('project')!=self.project or n in self.numbers:
                        raise ValueError('Wrong project or duplicate round')
                    self.numbers.add(n)
                    self.frozen.update(item['id'] for item in record['comments'])
                    if record['allowTaskExtraction'] and record['comments']:
                        self.paths[n]=path
                        if offline:
                            self.seals[n]=digest(raw)
                    continue
                if offline:
                    continue
                record=read(path)
                if record.get('sealedAt') or record.get('allowTaskExtraction') is not False:
                    raise ValueError('Missing checksum or invalid marker')
                for i,item in enumerate(record['comments']):
                    key=digest(encoded([path.name,i,item]))
                    if key not in self.done:
                        label(item['note']['text'])
                        if not isinstance(item['refs'],list) or not item['refs'] or not all(isinstance(r,str) for r in item['refs']):
                            raise ValueError()
                        self.fixed[key]=dict(item,file=path.name)
            except (ValueError,TypeError,KeyError,OSError,AttributeError):
                if offline:
                    raise ValueError('Invalid sealed review: '+path.name)
                self.bad.append(path.name)
        if not offline:
            self.begin()

    def begin(self):
        while True:
            stamp_id=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S.%fZ')
            path=safe(self.folder/'user-review'/(stamp_id+'.json'))
            if path.with_suffix('.sha256').exists():
                continue
            try:
                with path.open('xb') as f:
                    self.path=path
                    self.active=[]
                    f.write(encoded(self.record([])))
                    f.flush()
                    os.fsync(f.fileno())
                return
            except FileExistsError:
                continue

    def record(self,items):
        return dict(project=self.project,startedAt=self.path.stem,round=None,
                    sealedAt=None,allowTaskExtraction=False,comments=items)

    def close(self):
        if not self.closed:
            self.seal()
            self.closed=True

    def check(self):
        if self.closed or safe(self.path).read_bytes()!=encoded(self.record(self.active)):
            raise ValueError('Closed or externally edited review')

    def save(self, doc):
        self.check()
        stored = {x['id']:x for x in self.active}
        frozen = self.frozen
        new = {}
        for ref,row,field in slots(doc):
            for note in row.get(field,[]):
                uid = note.get('ownerRef')
                if not uid or uid in frozen:
                    continue
                if note.get('authorId')!='owner' or not re.fullmatch('[a-f0-9-]{36}',uid):
                    raise ValueError('Invalid owner comment')
                body = {k:note[k] for k in ('id','at','target','scene','text','authorId','by') if k in note}
                label(body['text'])
                rec = new.setdefault(uid,dict(id=uid,refs=[],note=body))
                rec['refs'].append(ref)
                if rec['note']!=body:
                    raise ValueError()
        for k,item in new.items():
            if k in stored and stored[k]!=item:
                raise ValueError('Changed comment')
        save_review(self.folder, doc)
        write(self.path, self.record(list(new.values())))
        self.active = list(new.values())

    def seal(self, extract=True):
        self.check()
        if not self.active:
            self.begin()
            return None
        n=max(self.numbers,default=0)+1
        while (self.directory/f'tasks-{n:03}.json').exists():
            n+=1
        record=self.record(self.active)
        record.update(round=n,sealedAt=stamp(),allowTaskExtraction=extract)
        checksum=self.path.with_suffix('.sha256')
        fingerprint=digest(encoded(record))
        write(self.path,record)
        with checksum.open('xb') as f:
            f.write((fingerprint+'  '+self.path.name+'\n').encode('ascii'))
            f.flush()
            os.fsync(f.fileno())
        self.numbers.add(n)
        self.frozen.update(item['id'] for item in self.active)
        if extract:
            self.paths[n]=self.path
            self.seals[n]=fingerprint
        self.begin()
        return n

    def recover(self, key, mode):
        self.check()
        item = self.fixed[key]
        note = item['note']
        doc = compose(self.folder, self.active)
        refs = [k for k,r,f in slots(doc) if k in item['refs']]
        if not refs or mode not in ('discussion','resubmit'):
            raise ValueError()
        uid = digest(key.encode())[:32]
        uid = f'{uid[:8]}-{uid[8:12]}-{uid[12:16]}-{uid[16:20]}-{uid[20:]}'
        body = dict(text=label(note['text']),at=stamp(),authorId='owner',by='我',id=uid)
        for field in ('target','scene'):
            if isinstance(note.get(field),str):
                body[field]=note[field]
        if mode=='resubmit':
            if not any(r['id']==uid for r in self.active):
                updated = self.active+[dict(id=uid,refs=refs,note=body)]
                write(self.path,self.record(updated))
                self.active=updated
        else:
            path=self.folder/'comments.json'
            other=read(path)
            for ref in refs:
                pile=other.setdefault(ref,[])
                if not any(r.get('id')==uid for r in pile):
                    pile.append(body)
            write(path,other)
        write(self.resolved,self.done+[key])
        self.done.append(key)
        del self.fixed[key]

    def batch(self,n):
        if type(n)!=int or n<1:
            raise ValueError()
        if n not in self.paths:
            raise ValueError('Not a task round')
        raw=verified(self.paths[n])
        record=json.loads(raw)
        if record['allowTaskExtraction'] is not True or record['round']!=n:
            raise ValueError('Not eligible')
        fingerprint=digest(raw)
        if n in self.seals and self.seals[n]!=fingerprint:
            raise ValueError('Archive changed')
        path=safe(self.directory/f'tasks-{n:03}.json')
        db=read(path) if path.exists() else dict(stage='awaiting',tasks=[],source=fingerprint)
        if db['source']!=fingerprint:
            raise ValueError('Archive changed')
        return record['comments'],path,db

    def view(self,n):
        items,path,db=self.batch(n)
        return dict(n=n,items=items,rev=digest(encoded(db)),live=n in self.seals,
                    authorized=[k for i,k in self.permissions if i==n],**db)

    def handle(self,data,agent=False):
        if self.closed:
            raise ValueError('Closing')
        op=data['op']
        if agent and op not in ('pending','read','propose','start','done','blocked','sent'):
            raise ValueError('Browser confirmation required')
        if op=='pending':
            return [n for n in self.seals if self.batch(n)[2]['stage']=='awaiting']
        if op=='panel':
            self.check()
            batches=[]
            bad=self.bad.copy()
            for n in sorted(self.paths,reverse=True):
                try:
                    batches.append(self.view(n))
                except (ValueError,OSError,KeyError,TypeError):
                    bad.append(self.paths[n].name)
            return dict(count=len(self.active),fixed=self.fixed,bad=bad,rounds=batches)
        if op in ('seal','textOnly'):
            return self.seal(op=='seal')
        if op=='recover':
            self.recover(data['key'],data['mode'])
            return True
        n=data['n']
        if agent and n not in self.seals:
            raise ValueError('Past round needs a fresh selection in the browser')
        items,path,db=self.batch(n)
        if op=='read':
            return self.view(n)
        if op=='reopen' and not agent:
            if data['rev']!=digest(encoded(db)) or db['stage']!='awaiting':
                raise ValueError()
            self.seals[n]=db['source']
            return True
        if op in ('propose','confirm'):
            if data['rev']!=digest(encoded(db)):
                raise ValueError('Stale round')
            valid={x['id'] for x in items}
            if db['stage']=='confirmed' or (op=='propose' and db['stage']!='awaiting'):
                raise ValueError('Already handled')
            plans=[]
            for p in data['tasks']:
                refs=p['ids']
                if not isinstance(refs,list) or not refs or not set(refs)<=valid:
                    raise ValueError('Invalid source')
                status='candidate' if agent else p['status']
                if not agent and status not in ('pending','deferred','ignored'):
                    raise ValueError()
                plans.append(dict(id=secrets.token_hex(8),action=label(p['action']),ids=refs,status=status))
            db.update(tasks=plans,stage='proposed' if agent else 'confirmed',at=stamp())
            write(path,db)
            if not agent:
                self.seals[n]=db['source']
                for t in plans:
                    if t['status']=='pending':
                        self.permissions[n,t['id']]=digest(encoded(t))
            return True
        key=data['key']
        t=next((x for x in db['tasks'] if x['id']==key),None)
        if not t or db['stage']!='confirmed':
            raise ValueError()
        if op=='resolve' and not agent:
            if (data['rev']!=digest(encoded(db)) or t['status']!='running'
                    or (n,key) in self.permissions):
                raise ValueError()
            t.update(status='blocked',result=label(data['result']))
        elif op=='resume' and not agent:
            if data['rev']!=digest(encoded(db)) or t['status'] not in ('deferred','pending','blocked'):
                raise ValueError()
            self.seals[n]=db['source']
            t['status']='pending'
        elif op=='cancel' and not agent and t['status'] in ('pending','deferred','blocked'):
            t['status']='ignored'
        elif agent and self.permissions.get((n,key))==digest(encoded(t)):
            if op=='start' and t['status']=='pending':
                t['status']='running'
            elif op in ('done','sent','blocked') and t['status']=='running':
                t.update(status=op,result=label(data['result']))
            else:
                raise ValueError()
        else:
            raise ValueError('Not authorized')
        t['updated']=stamp()
        write(path,db)
        if t['status'] in ('pending','running'):
            self.permissions[n,key]=digest(encoded(t))
        else:
            self.permissions.pop((n,key),None)
        return t
