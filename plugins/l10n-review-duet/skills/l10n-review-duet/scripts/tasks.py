"""Exchange task data with the local review process, never execute text."""
import argparse
import http.client
import json
import re
from pathlib import Path


def call(folder, request):
    path=folder.resolve()/'.round-session'
    if path.is_symlink() or path.resolve()!=path:
        raise ValueError()
    port,key=path.read_text('ascii').split()
    if not re.fullmatch('[0-9a-f]{48}',key):
        raise ValueError()
    conn=http.client.HTTPConnection('127.0.0.1',int(port),timeout=12)
    try:
        conn.request('POST','/round-agent',json.dumps(request).encode(),
                     {'Content-Type':'application/json','X-Round-Key':key})
        response=conn.getresponse()
        if response.status!=200:
            raise ValueError()
        return json.loads(response.read())['result']
    finally:
        conn.close()


def offline(folder,request):
    import os
    from rounds import Session,safe
    if request['op'] not in ('pending','read','propose'):
        raise ValueError('Offline execution is disabled')
    folder=folder.resolve()
    with safe(folder/'.session.lock').open('a+b') as f:
        if os.name=='nt':
            import msvcrt
            f.seek(0)
            msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
        else:
            import fcntl
            fcntl.flock(f,fcntl.LOCK_EX | fcntl.LOCK_NB)
        return Session(folder,offline=True).handle(request,agent=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    parser.add_argument('op',choices=['pending','read','propose','start','done','blocked','sent'])
    parser.add_argument('n',type=int,nargs='?')
    parser.add_argument('key',nargs='?')
    parser.add_argument('--result')
    parser.add_argument('--file',type=Path)
    parser.add_argument('--offline',action='store_true')
    args=vars(parser.parse_args())
    transport=offline if args.pop('offline') else call
    folder=args.pop('folder')
    batch=args.pop('file')
    try:
        if args['op']=='propose':
            data=json.loads(batch.read_bytes()) if batch else {}
            args.update(rev=data['rev'],tasks=data['tasks'])
        print(json.dumps(transport(folder,args),ensure_ascii=False))
    except (OSError,KeyError,TypeError,ValueError,http.client.HTTPException):
        raise SystemExit('No live service, invalid batch, stale round or missing authorization. Check the task panel.')
