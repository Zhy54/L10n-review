"""Local, single-project companion for YiYue."""
import argparse, hashlib, json, os, secrets, tempfile, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import RLock, Thread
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
    result=[]
    for row in doc['rows']:
        if not row.get('versions'):
            raise ValueError('Missing original version')
        base=row['versions'][0]
        result.append((row['id'],(row['en'],base['id'],base['text'],base.get('kind'))))
    return result

import rounds
session=rounds.Session(folder)
def current():
    return encode(rounds.compose(folder,session.active))
initial=json.loads(current())
source=identity(initial)
import research
brief=research.ui_data(folder,initial)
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
def build_assets(locale):
    def asset(name):
        return (app.parent/'assets'/name).read_text(encoding='utf-8')
    def optional_art(name):
        try:return asset(name)
        except FileNotFoundError:return ''
    page=asset('index.html')
    style='\n'.join(asset(n+'.css') for n in ('style','versions','feedback','portable','collab'))
    code='\n'.join(asset(n+'.js') for n in ('icons','tags','sync','preferences','view','actions','people','terms','receive','exchange'))
    page,code=translate(app.parent/'assets',locale,page,code)
    if config.get('format')=='duiye/1':
        page=page.replace('<div id="app">','<div id="app" style="display:none">')
        style+='\n'+asset('joint.css')
        from language import paired_ui
        code=paired_ui(app.parent/'assets',locale,asset('joint.js'))+'\n'+code
    code+='\n'+asset('rounds.js')
    code=asset('prompts.js')+'\n'+asset('research.js')+'\n'+code
    style+=asset('rounds.css')+'\n'+asset('research.css')
    # Only static, translated templates go into the bundle. Project data comes from /state.
    head,body=page.split('<body>',1)
    template,script=body.split('<script>',1)
    template=template.replace('<!--ART-->',optional_art('art.svg')).replace('<!--NIGHT-->',optional_art('night.svg'))
    script=script.split('</script>',1)[0].replace('/*DATA*/','const examples=[]').replace('/*APP*/',code)
    script='document.body.innerHTML='+json.dumps(template,ensure_ascii=False)+';\n'+script
    head=head.replace('<style>/*STYLE*/</style>','<link rel="stylesheet" href="review.css">')
    shell=head+'<body><script src="review.js" defer></script></body></html>'
    return {'':(shell.encode(),'text/html'),'review.js':(script.encode(),'text/javascript'),
            'review.css':(style.encode(),'text/css')}


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def handle(self):
        try:
            super().handle()
        except ConnectionError:
            # A closed or reloaded tab may discard an idle connection or a response.
            self.close_connection=True
    def send(self,code,obj,mime=None):
        data=obj if isinstance(obj,bytes) else encode(obj)
        self.send_response(code)
        self.send_header('Content-Type',mime or ('text/html' if isinstance(obj,bytes) else 'application/json')+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Security-Policy',"default-src 'none'; connect-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'")
        try:
            self.end_headers()
            self.wfile.write(data)
        except ConnectionError:
            # A lost response must not turn a completed save into a second HTTP reply.
            self.close_connection=True
    def do_GET(self):
        with guard:self.get_locked()
    def get_locked(self):
        if self.headers.get('Host')!=host:
            return self.send(403,{})
        root='/'+token+'/'
        if self.path in (root,root+'review.js',root+'review.css'):
            assets=build_assets(appearance()['locale'])
            return self.send(200,*assets[self.path[len(root):]])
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
            raw, ui = current(), progress.read_bytes()
            return self.send(200,dict(doc=json.loads(raw),ui=json.loads(ui),rev=revision(raw,ui),folder=str(folder),config=config,research=brief))
        if self.path=='/'+token+'/replies':
            try: data=read(replies)
            except (ValueError,OSError):return self.send(422,{})
            return self.send(200,data)
        self.send(404,{})
    def do_POST(self):
        with guard:self.post_locked()
    def post_locked(self):
        if session.closed:return self.send(409,{})
        if self.path=='/round-agent':
            if (self.headers.get('Host')!=host or self.headers.get('Origin') or
                self.headers.get('X-Round-Key')!=session.secret):
                return self.send(403,{})
            try:
                size=int(self.headers['Content-Length'])
                if not 0<size<=2000000:raise ValueError()
                answer=session.handle(json.loads(self.rfile.read(size)),agent=True)
                return self.send(200,dict(result=answer))
            except (ValueError,TypeError,KeyError,OSError):
                return self.send(409,{})
        if self.path not in ('/'+token+'/save','/'+token+'/locale','/'+token+'/rounds') or self.headers.get('Host')!=host or self.headers.get('Origin')!='http://'+host or self.headers.get('Content-Type')!='application/json':
            return self.send(403,{})
        try:
            size=int(self.headers['Content-Length'])
            if not 0<size<=32000000:return self.send(413,{})
            data=json.loads(self.rfile.read(size))
            if self.path.endswith('/rounds'):
                if data['op'] in ('seal','textOnly','recover','exit') and data['rev']!=revision(current(), progress.read_bytes()):
                    return self.send(409,{})
                if data['op']=='exit':
                    session.close()
                    self.send(200,dict(result=True))
                    Thread(target=server.shutdown,daemon=True).start()
                    return
                return self.send(200,dict(result=session.handle(data)))
            if self.path.endswith('/locale'):
                prefs=folder/'appearance.json'
                if data.get('locale') not in ('en','zh-CN','zh-TW'):return self.send(422,{})
                put(prefs,settings(appearance(),['locale='+data['locale']]))
                return self.send(200,{})
            raw, ui = current(), progress.read_bytes()
            if data['rev']!=revision(raw,ui):return self.send(409,{})
            if 'doc' not in data:
                if not isinstance(data.get('ui'),dict):raise ValueError()
                put(progress,data['ui'])
                return self.send(200,dict(rev=revision(raw,encode(data['ui']))))
            if identity(data['doc'])!=source:return self.send(422,{})
            changed = data['doc']!=json.loads(raw)
            if changed:session.save(data['doc'])
            put(progress,data['ui'])
            self.send(200,dict(rev=revision(current(),progress.read_bytes())))
        except (KeyError,ValueError,TypeError,OSError):
            self.send(500,{})

def local_server():
    # Some systems allocate low ports that web browsers refuse to open.
    for _ in range(32):
        try:
            return ThreadingHTTPServer(('127.0.0.1',49152+secrets.randbelow(16384)),Handler)
        except OSError:
            continue
    raise SystemExit('No available local review port.')

def watch_close():
    import signal
    def interrupted(*_):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, interrupted)
    if os.name != 'nt':
        signal.signal(signal.SIGHUP, interrupted)
        return
    import ctypes
    from ctypes import wintypes
    callback = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.DWORD)

    @callback
    def closing(event):
        if event not in (2, 5, 6):
            return False
        if guard.acquire(timeout=2):
            try:
                session.close()
                (folder/'.round-session').unlink(missing_ok=True)
            except (OSError, ValueError):
                pass  # The original file remains for isolation on next startup.
            finally:
                guard.release()
        return True

    register = ctypes.WinDLL('kernel32', use_last_error=True).SetConsoleCtrlHandler
    register.argtypes = [callback, wintypes.BOOL]
    register.restype = wintypes.BOOL
    if not register(closing, True):
        raise ctypes.WinError(ctypes.get_last_error())
    signal.signal(signal.SIGBREAK, interrupted)
    return closing  # Keep the native callback alive for the service lifetime.


with local_server() as server:
    close_handler = watch_close()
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
    link=rounds.safe(folder/'.round-session')
    with tempfile.NamedTemporaryFile(dir=folder,delete=False) as stream:
        stream.write(f'{server.server_port} {session.secret}'.encode('ascii'))
    os.replace(stream.name,link)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:
        with guard:
            link.unlink(missing_ok=True)
            session.close()
