"""Local, single-project companion for YiYue."""
import argparse, hashlib, json, os, secrets, tempfile, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import RLock
from pathlib import Path

app = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('folder', type=Path)
parser.add_argument('--no-browser', action='store_true')
args = parser.parse_args()
folder = args.folder.absolute().resolve()
lock = (folder/'.session.lock').open('a+b')
try:
    if os.name=='nt':
        import msvcrt
        msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
    else:
        import fcntl
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
except OSError:
    raise SystemExit('Project already running. Use the existing window.')

def read(file):
    return json.loads(file.read_text(encoding='utf-8-sig'))

config = read(folder/'project.json')
def path(key):
    p = (folder/config[key]).resolve()
    if p.name!={'reviews':'reviews.json','progress':'progress.private.json','replies':'replies.json'}[key] or p.parent != folder or p.suffix != '.json' or p.name.lower() == 'project.json':
        raise ValueError(key)
    return p

review, progress, replies = files = [path(k) for k in ('reviews','progress','replies')]
assert len(set(files)) == 3
def encode(value):
    return (json.dumps(value, ensure_ascii=False, indent=2)+'\n').encode()

def put(file, value):
    data = encode(value)
    if file.exists() and file.read_bytes()==data:
        return
    with tempfile.NamedTemporaryFile(dir=folder,delete=False) as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name,file)

def revision(doc_bytes, ui_bytes):
    return hashlib.sha256(doc_bytes+b'\0'+ui_bytes).hexdigest()

def identity(doc):
    if doc['id']!=config['id'] or doc['format']!=config.get('format','yiyue/1') or not doc['rows']:
        raise ValueError()
    if doc['format']=='duiye/1':
        records=doc['joint']['entries']
        if len(records)*2!=len(doc['rows']):raise ValueError('条目不成对')
        for i,k in enumerate(records):
            if k['indices']!=[2*i,2*i+1]:raise ValueError('配对位置无效')
            for j,lang in enumerate(('zh-CN','zh-TW')):
                row=doc['rows'][2*i+j]
                if row['language']!=lang or row['id']!=k['uid']+'@'+lang or row['en']!=k['en']:raise ValueError('配对不匹配')
    return [(r['id'],r['en']) for r in doc['rows']]

initial=read(review)
source=identity(initial)
term_sources={}
del initial
if len({k for k,_ in source})!=len(source):
    raise ValueError('条目标识重复')
token=secrets.token_urlsafe(24)
guard=RLock()
from yiyue import settings, DEFAULT
prefs=folder/'appearance.json'
def appearance():
    return settings(read(prefs),[]) if prefs.exists() else dict(DEFAULT,locale='zh-CN')
from language import translate
def build_page(locale):
    def asset(name):
        return (app.parent/'assets'/name).read_text(encoding='utf-8')
    page=asset('index.html')
    style='\n'.join(asset(n+'.css') for n in ('style','versions','feedback','portable','collab'))
    code='\n'.join(asset(n+'.js') for n in ('icons','tags','sync','preferences','view','actions','people','terms','receive','exchange'))
    page,code=translate(app.parent/'assets',locale,page,code)
    if config.get('format')=='duiye/1':
        style+='\n'+asset('joint.css')
        from language import paired_ui
        code=paired_ui(app.parent/'assets',locale,asset('joint.js'))+'\n'+code
    return (page.replace('/*DATA*/','const examples=[]').replace('/*STYLE*/',style)
            .replace('<!--ART-->',asset('art.svg')).replace('<!--NIGHT-->',asset('night.svg'))
            .replace('/*APP*/',code)).encode()

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def send(self,code,obj,mime=None):
        data=obj if isinstance(obj,bytes) else encode(obj)
        self.send_response(code)
        self.send_header('Content-Type',mime or ('text/html' if isinstance(obj,bytes) else 'application/json')+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Security-Policy',"default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        with guard:self.get_locked()
    def get_locked(self):
        if self.headers.get('Host')!=host:
            return self.send(403,{})
        if self.path=='/'+token+'/':
            return self.send(200,build_page(appearance()['locale']))
        prefix='/'+token+'/shots/'
        if self.path.startswith(prefix):
            name=self.path[len(prefix):]
            path=(folder/'shots'/name).resolve()
            if name.endswith('.png') and name[:-4].isdecimal() and path.parent==folder/'shots' and path.is_file():
                return self.send(200,path.read_bytes(),'image/png')
            return self.send(404,{})
        if self.path=='/'+token+'/appearance':
            try:return self.send(200,appearance())
            except (ValueError,OSError,KeyError,TypeError):return self.send(422,{})
        if self.path=='/'+token+'/state':
            raw, ui = review.read_bytes(), progress.read_bytes()
            return self.send(200,dict(doc=json.loads(raw),ui=json.loads(ui),rev=revision(raw,ui),folder=str(folder),config=config,termSources=term_sources))
        if self.path=='/'+token+'/replies':
            try: data=read(replies)
            except (ValueError,OSError):return self.send(422,{})
            return self.send(200,data)
        self.send(404,{})
    def do_POST(self):
        with guard:self.post_locked()
    def post_locked(self):
        if self.path not in ('/'+token+'/save','/'+token+'/locale') or self.headers.get('Host')!=host or self.headers.get('Origin')!='http://'+host or self.headers.get('Content-Type')!='application/json':
            return self.send(403,{})
        try:
            size=int(self.headers['Content-Length'])
            if not 0<size<=32000000:return self.send(413,{})
            data=json.loads(self.rfile.read(size))
            if self.path.endswith('/locale'):
                prefs=folder/'appearance.json'
                if data.get('locale') not in ('en','zh-CN','zh-TW'):return self.send(422,{})
                put(prefs,settings(appearance(),['locale='+data['locale']]))
                return self.send(200,{})
            raw, ui = review.read_bytes(), progress.read_bytes()
            if data['rev']!=revision(raw,ui):return self.send(409,{})
            if 'doc' not in data:
                if not isinstance(data.get('ui'),dict):raise ValueError()
                put(progress,data['ui'])
                return self.send(200,dict(rev=revision(raw,encode(data['ui']))))
            if identity(data['doc'])!=source:raise ValueError()
            changed = data['doc']!=json.loads(raw)
            if changed:put(review,data['doc'])
            put(progress,data['ui'])
            self.send(200,dict(rev=revision(encode(data['doc']) if changed else raw,encode(data['ui']))))
        except (KeyError,ValueError,TypeError,OSError):
            self.send(500,{})

with ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
    host='127.0.0.1:'+str(server.server_port)
    url='http://'+host+'/'+token+'/'
    if args.no_browser:
        print(url, flush=True)
    else:
        try:
            opened = webbrowser.open(url)
        except (OSError, webbrowser.Error):
            opened = False
        if not opened:
            raise SystemExit('Could not open a browser. Start the review locally in a desktop session.')
        print('Review opened in your local browser. Press Ctrl+C to stop.', flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
