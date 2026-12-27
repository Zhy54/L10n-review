"""Create or resume YiYue review projects with the Python standard library."""
import argparse
import csv
from reply import load_project
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import sys
import tempfile
from importer import build

HERE=Path(__file__).resolve().parent
KIT=HERE.parent
REF=KIT/'references'
DEFAULT={
    'locale':'en',
    'day':{'sheet':'#f5efdf','panel':'#efe8d7','ink':'#000000','accent':'#4b3c89'},
    'night':{'sheet':'#eee7ce','panel':'#e8dfc3','ink':'#000000','accent':'#4b3c89'},
    'keys':{'prev':'ArrowUp','next':'ArrowDown','approve':'Enter','theme':'t'},
    'fontSize':17,'lineHeight':1.65,'maxWidth':960
}


def write(p,data):
    if not isinstance(data,str):
        data=json.dumps(data,ensure_ascii=False,indent=2)+'\n'
    p.write_bytes(data.encode('utf-8'))


def settings(data,changes):
    data.setdefault('locale','zh-CN')
    for pair in changes:
        name,eq,value=pair.partition('=')
        if not eq:
            raise ValueError('配置格式为 day.sheet=#fffafa')
        parts=name.split('.')
        owner=data if len(parts)==1 else data[parts[0]]
        k=parts[-1]
        if len(parts)>2 or k not in owner or isinstance(owner[k],dict):
            raise ValueError('未知设置 '+name)
        owner[k]=float(value) if k=='lineHeight' else int(value) if k in ('maxWidth','fontSize') else value
    if data['locale'] not in ('en','zh-CN','zh-TW'):
        raise ValueError('Language: en, zh-CN, zh-TW')
    if set(data)!=set(DEFAULT):
        raise ValueError('配置项不完整')
    for mode in ('day','night'):
        if set(data[mode])!=set(DEFAULT[mode]) or not all(re.fullmatch('#[a-fA-F0-9]{6}',c) for c in data[mode].values()):
            raise ValueError('颜色需要 # 加六位十六进制数字')
    keys=data['keys']
    if set(keys)!=set(DEFAULT['keys']) or len(set(keys.values()))!=4 or not all(re.fullmatch('[a-z0-9]|Enter|Arrow(Up|Down|Right|Left)',s) for s in keys.values()):
        raise ValueError('快捷键不可重复，只支持小写字母、数字、Enter 和方向键')
    if not 14<=data['fontSize']<=30 or not 1.2<=data['lineHeight']<=2.6 or not 640<=data['maxWidth']<=1600:
        raise ValueError('检查字号、行距和正文宽度')
    return data


def prepare(src):
    if src.is_dir():
        if not (src/'project.json').is_file() or not (src/'appearance.json').is_file():
            raise ValueError('请选择本工具创建的 .yiyue 目录')
        return src
    target=src.with_name(src.name+'.yiyue')
    if target.exists():
        if not (target/'project.json').exists():
            raise ValueError('同名目录已存在，原目录未改动')
        cfg=json.loads((target/'project.json').read_text(encoding='utf-8-sig'))
        if cfg.get('sourceSha256')!=hashlib.sha256(src.read_bytes()).hexdigest():
            raise ValueError('输入内容已变。请另存新文件建立新项目，或打开原 .yiyue 文件夹继续审阅。')
        return prepare(target)
    return put_new(target,build(src))


def put_new(target,doc):
    if len(json.dumps(doc,ensure_ascii=False).encode())>12000000:
        raise ValueError('文档过大，请按完整章节分批')
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        p=Path(tmp)/'review'
        p.mkdir()
        write(p/'project.json',dict(id=doc['id'],sourceSha256=doc['sourceSha256'],reviews='reviews.json',progress='progress.private.json',replies='replies.json'))
        from rounds import initialize
        initialize(p,doc)
        write(p/'progress.private.json',{})
        write(p/'replies.json',dict(id=doc['id'],format='yiyue/reply-1',replies=[]))
        write(p/'appearance.json',DEFAULT)
        for name in ['ASSISTANT_PROTOCOL.md','protocol.zh-CN.md','preferences.md','replies.md','research.md','project.md']:
            write(p/('README.md' if name=='project.md' else name),(REF/name).read_text(encoding='utf-8'))
        write(p/'AGENTS.md','Read README.md and project.json. Use tasks.py only for confirmed task actions. Never read progress.private.json or approve on behalf of a user. 先读 README.md、protocol.zh-CN.md 和 project.json。不得读取 progress.private.json。按请求用 reply.py 追加回复，用 tasks.py 领取经本人确认的任务。禁止代选和上传。\n')
        write(p/'.gitignore','*\n')
        p.rename(target)
    return target


def arguments(description, default=None, *, paired=False):
    ap=argparse.ArgumentParser(description=description, allow_abbrev=False)
    ap.add_argument('input',type=Path,nargs='?',default=default,help='UTF-8 source file or project folder')
    ap.add_argument('--prepare',action='store_true',help='Create or check the project without launching')
    ap.add_argument('--no-browser',action='store_true',help='Print a private link in your own terminal instead of opening the browser. Do not share it.')
    ap.add_argument('--set',action='extend',nargs='+',default=[],metavar='KEY=VALUE',help='Save preferences on an existing folder and exit')
    ap.add_argument('--lang',choices=['en','zh-CN','zh-TW'])
    if paired:
        ap.add_argument('--columns',nargs=3,metavar=('SOURCE','FIRST','SECOND'),
                        help='Three column labels, optionally prefixed with language tags, e.g. en=English fr=French ja=Japanese')
    args=ap.parse_args()
    if args.input is None:
        ap.error('Specify an input file or project folder')
    if not (args.input.is_file() or args.input.is_dir()):
        raise ValueError('Input file or project folder not found: '+str(args.input))
    if args.set and not args.input.is_dir():
        raise ValueError('Pass a project directory to --set')
    return args


def main():
    launch(arguments('L10n Review Duet 0.1.2 | bilingual .yiyue review'))


def launch(args):
    folder=prepare(args.input.absolute().resolve())
    d, *_ = load_project(folder)
    if not (folder/'progress.private.json').is_file():
        raise ValueError('Incomplete project. Restore the complete folder before reopening.')
    if not d.get('sections') or not all(isinstance(s,str) and s.strip() for s in d['sections']):
        raise ValueError('目录或正文为空')
    file=folder/'appearance.json'
    opts=settings(json.loads(file.read_text(encoding='utf-8-sig')),args.set)
    if args.lang:opts['locale']=args.lang
    if args.set or args.lang:
        with tempfile.NamedTemporaryFile(dir=folder,delete=False) as f:
            f.write((json.dumps(opts,ensure_ascii=False,indent=2)+'\n').encode())
        os.replace(f.name,file)
        if args.set:
            print('Preferences saved. The page will update automatically.',flush=True)
            return
    print(folder,flush=True)
    if d['format']=='duiye/1':
        print(f"{len(d['sections'])} sections / {len(d['joint']['entries'])} pairs / {len(d['rows'])} rows",flush=True)
    else:
        print(f"{len(d['sections'])} sections / {len(d['rows'])} entries",flush=True)
    if args.prepare:
        return
    sys.argv=[str(HERE/'server.py'),str(folder)]+(['--no-browser'] if args.no_browser else [])
    runpy.run_path(sys.argv[0],run_name='__main__')


if __name__=='__main__':
    try:
        main()
    except (ValueError,KeyError,TypeError,OSError,csv.Error) as exc:
        sys.exit(f'L10n Review Duet 0.1.2 · {exc}')
