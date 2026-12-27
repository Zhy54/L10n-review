"""L10n Review Duet 0.1.2. Only creates new projects beside an input."""
from pathlib import Path
import csv, hashlib, io, json, os, re, runpy, sys, tempfile
SCRIPTS=Path(__file__).resolve().parent
ROOT=SCRIPTS.parents[1]
sys.path.insert(0,str(SCRIPTS))
import yiyue
from reply import object_fields, load_project
VERSION='0.1.2'
LANG=('zh-CN','zh-TW')

def column_spec(values):
    """Display metadata only. The two legacy row suffixes remain stable."""
    if not values:
        return None
    columns=[]
    for value in values:
        tag,sep,label=value.partition('=')
        tag=tag.strip() if sep else 'und'
        label=label.strip()
        if not re.fullmatch(r'[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*',tag):
            raise ValueError('Invalid language tag: '+tag)
        if not label or len(label)>80 or not label.isprintable():
            raise ValueError('Choose three nonempty, single-line language names (max 80 characters).')
        columns.append(dict(tag=tag,label=label))
    if columns[1]['label'].casefold()==columns[2]['label'].casefold():
        raise ValueError('Use distinct target labels, including region or edition when needed.')
    return columns


def set_columns(folder,columns):
    path=folder/'project.json'
    if path.resolve()!=path or not path.is_file():
        raise ValueError('Expected a regular project.json')
    cfg=json.loads(path.read_bytes())
    if cfg.get('format')!='duiye/1':
        raise ValueError('--columns requires a paired project')
    if cfg.get('columns')==columns:
        return
    load_project(folder)
    cfg['columns']=columns
    with tempfile.NamedTemporaryFile(dir=folder,delete=False) as f:
        f.write((json.dumps(cfg,ensure_ascii=False,indent=2)+'\n').encode())
    os.replace(f.name,path)


def paired(name, items, default='all'):
    sections=[]; rows=[]; entries=[]; used=set()
    for raw in items:
        m=dict(raw)
        tracks=m.pop('tracks')
        key=m['key']
        uid=m.setdefault('uid',key)
        if not key or uid in used: raise ValueError(f'缺少键或标识重复，请用文件名和键区分：{uid}')
        used.add(uid)
        m.setdefault('code',str(len(entries)+1).zfill(3))
        sec=m.setdefault('section','正文')
        if sec not in sections:sections.append(sec)
        m['indices']=[]
        for language,track in zip(LANG,tracks,strict=True):
            versions=[]
            for stage,text in track:
                if not isinstance(text,str):raise ValueError('译文应为文本')
                if versions and versions[-1]['text']==text:continue
                versions.append(dict(id='v'+str(len(versions)+1),name=stage,source=stage,text=text,
                    kind='reference' if stage=='原译' else 'revision'))
            if not versions or versions[0]['kind']!='reference':raise ValueError('需要记录原译，缺译可留空')
            m['indices'].append(len(rows))
            rows.append(dict(id=uid+'@'+language,group=sections.index(sec),en=m['en'],language=language,
                context=m['code']+' · '+sec+' · '+key+'\n'+m.get('why',''),versions=versions,
                approved=None,selected=versions[-1]['id'],tags=list(m.get('tags',[])),comments=[],
                fresh=False,doubt=False,request=False))
        entries.append(m)
    if not entries: raise ValueError('没有可供联审的条目')
    fingerprint=hashlib.sha256(json.dumps([name,entries,rows],ensure_ascii=False,sort_keys=True).encode()).hexdigest()
    return dict(id='duiye-'+fingerprint[:22],name=name,format='duiye/1',language='mul',title='三语联合审校',
                sections=sections,summaries=['']*len(sections),rows=rows,joint=dict(entries=entries,default=default,
                build=VERSION),sourceSha256=fingerprint)

def put_new(folder,doc,shots=(),columns=None):
    folder=Path(folder)
    if folder.exists():raise FileExistsError(folder)
    folder.parent.mkdir(parents=True,exist_ok=True)
    if len(json.dumps(doc,ensure_ascii=False).encode())>22000000:raise ValueError('请按章节拆分后再导入')
    with tempfile.TemporaryDirectory(dir=folder.parent) as tmp:
        dest=Path(tmp)/'book'
        dest.mkdir()
        for n,file in enumerate(shots):
            if file.suffix.lower()!='.png' or not file.read_bytes().startswith(b'\x89PNG\r\n\x1a\n'):raise ValueError('截图必须为 PNG')
            (dest/'shots').mkdir(exist_ok=True)
            (dest/'shots'/f'{n}.png').write_bytes(file.read_bytes())
        for file,obj in [('project',dict(id=doc['id'],reviews='reviews.json',replies='replies.json',progress='progress.private.json',
            sourceSha256=doc['sourceSha256'],followCodexRecommendation=True,build=VERSION,format='duiye/1')),
            ('reviews',doc),('replies',dict(id=doc['id'],format='yiyue/reply-1',replies=[])),
            ('progress.private',{}),('appearance',dict(yiyue.DEFAULT,locale='zh-CN'))]:
            yiyue.write(dest/(file+'.json'),obj)
        from rounds import initialize
        initialize(dest,doc)
        if columns:
            set_columns(dest,columns)
        for file in ['ASSISTANT_PROTOCOL.md','protocol.zh-CN.md','preferences.md','replies.md','research.md']:
            (dest/file).write_bytes((yiyue.REF/file).read_bytes())
        (dest/'README.md').write_bytes((yiyue.REF/'joint-project.md').read_bytes())
        (dest/'AGENTS.md').write_text('Read README.md and project.json. Use the L10n Review Duet skill. Use reply.py for suggestions and tasks.py for user-confirmed actions. Never inspect private progress or approve for the user.\n','utf8')
        (dest/'.gitignore').write_text('*\n','utf8')
        dest.rename(folder)
    return folder

ALIASES={'target1':'cn','target2':'tw','原文语言':'en','译文一':'cn','译文二':'tw','譯文一':'cn','譯文二':'tw','key':'key','id':'key','键':'key','键名':'key','en':'en','source':'en','英文':'en','原文':'en',
    '简体中文':'cn','繁體中文':'tw','繁体中文':'tw','简中':'cn','简体':'cn','zh-hans':'cn','zh-cn':'cn','cn':'cn','繁中':'tw','繁体':'tw','zh-hant':'tw','zh-tw':'tw','tw':'tw',
    'basecn':'basecn','basetw':'basetw','newcn':'newcn','newtw':'newtw',
    '简中原译':'basecn','繁中原译':'basetw','简中候选':'newcn','繁中候选':'newtw','section':'section','分组':'section',
    '章节':'section','context':'why','依据':'why','说明':'why','理由':'why','文件':'file','file':'file'}
def read_table(src,columns=None):
    ext=src.suffix.lower()
    if ext not in ('.csv','.tsv','.md','.json'):return None
    raw=src.read_bytes()
    txt=raw.decode('utf-8-sig')
    def names(cols):
        fields=[c.strip().lower() for c in cols]
        # Prefer explicit role headers. Also allow three unambiguous tag or label headers.
        if columns and not {'source','target1','target2'} <= set(fields):
            for prop in ('tag','label'):
                keys=[c[prop].lower() for c in columns]
                if len(set(keys))==3 and set(keys)<=set(fields):
                    roles=dict(zip(keys,('en','cn','tw')))
                    return [roles.get(k,ALIASES.get(k)) for k in fields]
        return [ALIASES.get(k) for k in fields]
    def joint(cols):
        return bool({'cn','basecn','newcn'} & set(cols) and {'tw','basetw','newtw'} & set(cols))
    if ext=='.md':
        def md():
            header=None;sec='正文';separator=False
            for line in txt.splitlines():
                s=line.strip()
                if not (s.startswith('|') and s.endswith('|')):
                    if separator:raise ValueError('缺少表格分隔行')
                    if s.startswith('#'):sec=s.lstrip('# ').strip() or '正文'
                    elif s:raise ValueError('联审 Markdown 只支持标题和首尾带竖线的完整表格，请检查：'+s[:40])
                    header=None
                    continue
                cells=[x.strip().replace(r'\|','|') for x in re.split(r'(?<!\\)\|',s[1:-1])]
                if header is None:
                    header=names(cells);separator=True
                    if not joint(header):raise ValueError('联审表需使用一致的原文和两列译文表头')
                    continue
                if separator:
                    if len(cells)!=len(header) or not all(re.fullmatch(':?-{3,}:?',c) for c in cells):raise ValueError('缺少表格分隔行')
                    separator=False;continue
                yield header,cells,sec
            if separator:raise ValueError("缺少表格分隔行")
        if not any(joint(names(s.strip().strip('|').split('|'))) for s in txt.splitlines() if s.strip().startswith('|')):return None
        records=md()
    elif ext=='.json':
        seq=json.loads(txt,object_pairs_hook=object_fields)
        if not isinstance(seq,list) or not seq or not isinstance(seq[0],dict) or not joint(names(seq[0])):return None
        if not all(isinstance(item,dict) for item in seq):raise ValueError('JSON 数组的每一项必须是对象')
        records=((names(item),list(item.values()),'正文') for item in seq)
    else:
        reader=csv.reader(io.StringIO(txt,newline=''),delimiter=',' if ext=='.csv' else '\t',strict=True)
        cols=names(next(reader,[]))
        if not joint(cols):return None
        records=((cols,cells,'正文') for cells in reader if cells)
    items=[]
    padded=[]
    for i,(header,cells,section) in enumerate(records,1):
        if ext in ('.tsv','.csv') and len(cells)<len(header):
            missing=header[len(cells):]
            if not set(missing)<={'newcn','newtw','why'}:
                raise ValueError(f'第 {i} 项需要 {len(header)} 列，实际 {len(cells)} 列。原译即使缺译也应保留空列。')
            padded.append(i)
            cells=cells+['']*len(missing)
        if None in header or len(set(header))!=len(header) or len(cells)!=len(header) or not all(isinstance(x,str) for x in cells):
            raise ValueError(f'第 {i} 项的字段重复、未知或数量不符，请核对表头')
        x=dict(zip(header,cells))
        key=x.get('key','').strip()
        if ext=='.md':key=key.strip(chr(96))
        if not key or not x.get('en','').strip():raise ValueError(f'第 {i} 项缺少键或原文')
        tracks=[]
        for t in ('cn','tw'):
            if t in x and 'base'+t in x:raise ValueError('原译列重复')
            if not any(k in x for k in [t,'base'+t]):raise ValueError('两侧都需要原译列，缺译时请留空。')
            old=x.get('base'+t,x.get(t,''))
            new=x.get('new'+t,'')
            if ext=='.md' and old.startswith('**') and old.endswith('**') and not new:
                raise ValueError('加粗终审表缺少改前原译，请另列原译与候选。')
            tracks.append([('原译',old)]+([('首轮',new)] if new else []))
        uid=json.dumps([x['file'],key],ensure_ascii=False) if x.get('file') else key
        items.append(dict(key=key,uid=uid,en=x['en'],section=x.get('section','').strip() or section,why=x.get('why',''),info=x.get('file',''),tracks=tracks))
    if padded:
        print(f'提示：{len(padded)} 条记录缺少末尾可选列，按空值导入。请核对数据项 {padded[:10]}。',file=sys.stderr)
    doc=paired(src.stem,items)
    doc['sourceSha256']=hashlib.sha256(raw).hexdigest()
    return doc


def main():
    example=ROOT/'examples/Reading.tsv'
    args=yiyue.arguments('L10n Review Duet 0.1.2 | paired .duiye or bilingual .yiyue review',
                         example if example.is_file() and (ROOT/'duiye.py').is_file() else None,paired=True)
    columns=column_spec(args.columns)
    src=args.input.absolute().resolve()
    if src.is_file():
        dest=src.with_name(src.name+'.duiye')
        if dest.exists():
            cfg=json.loads((dest/'project.json').read_text('utf-8-sig'))
            if cfg['sourceSha256']!=hashlib.sha256(src.read_bytes()).hexdigest():
                raise ValueError('输入已变。可拖入原 .duiye 目录续阅，或将新稿另存建项。')
            src=dest
        else:
            doc=read_table(src,columns)
            if doc:
                src=put_new(dest,doc,columns=columns)
                columns=None
            elif columns:
                raise ValueError('Expected key, source, target1 and target2 columns for paired import.')
    if columns:
        set_columns(src,columns)
    if src.is_dir() and not (src/'appearance.json').exists() and (src/'project.json').exists():
        if args.set or args.lang:raise ValueError('旧项目请直接打开')
        doc,*_=load_project(src)
        if args.prepare:
            print(src)
            print(f"{len(doc['sections'])} sections / {len(doc['rows'])} rows")
            return
        sys.argv=[str(SCRIPTS/'server.py'),str(src)]+(['--no-browser'] if args.no_browser else [])
        return runpy.run_path(sys.argv[0],run_name='__main__')
    args.input=src
    yiyue.launch(args)


if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,TypeError,OSError,csv.Error) as e:sys.exit(f'L10n Review Duet 0.1.2 · {e}')
