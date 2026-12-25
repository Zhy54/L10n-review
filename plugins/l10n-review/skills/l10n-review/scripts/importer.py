"""Strict bilingual import. No source or prior review is overwritten."""
import csv
from reply import object_fields
import json
import re
import hashlib
import io
from pathlib import Path
from collections import Counter

FIELDS = {
    "source": "source en english 原文 英文 源文",
    "translation": "translation target zh zh-cn chinese 译文 中文 简中 翻译",
    "section": "section chapter sheet 目录 章节 分组",
    "key": "id key 键 键名 编号",
    "context": "context note 上下文 备注 说明",
    "summary": "summary 摘要",
    "tags": "tags 标签",
    "alt1": "alt1 备选1",
    "alt2": "alt2 备选2",
}
LOOKUP = {word:name for name,aliases in FIELDS.items() for word in aliases.split()}


def table(lines, heading='', markdown=False):
    head = None
    separator=False
    for n, cells in lines:
        if not cells or not any(cells):
            continue
        if head is None:
            head = [LOOKUP.get(k.strip().lower()) for k in cells]
            if None in head or len(set(head))!=len(head) or not {'source','translation'}.issubset(head):
                raise ValueError(f'第 {n} 行表头应包含原文、译文。未知列、同义重复列需先整理。')
            continue
        if len(cells)!=len(head):
            raise ValueError(f'第 {n} 行列数不符')
        if markdown and not separator:
            separator=True
            if not all(re.fullmatch(r':?-{3,}:?',cell.strip()) for cell in cells):
                raise ValueError(f'第 {n} 行缺少表格分隔行')
            continue
        row=dict(zip(head,cells))
        if heading and not row.get('section'):
            row['section']=heading
        yield n,row


def parse(text,ext):
    if ext in ('.csv','.tsv'):
        reader=csv.reader(io.StringIO(text,newline=''),delimiter=',' if ext=='.csv' else '\t',strict=True)
        yield from table((reader.line_num,cells) for cells in reader)
        return
    if ext=='.json':
        data=json.loads(text,object_pairs_hook=object_fields)
        if not isinstance(data,list):
            raise ValueError('JSON 需要双语记录数组')
        for n,row in enumerate(data,1):
            if not isinstance(row,dict) or not set(row)<=set(FIELDS) or not all(isinstance(x,str) for x in row.values()):
                raise ValueError(f'第 {n} 项需要规范字段和字符串值')
            yield n,row
        return
    if ext not in ('.txt','.md'):
        raise ValueError('请先由助手转换为 UTF-8 双语表或记录数组')
    plain=[(n,s) for n,s in enumerate(text.splitlines(),1) if s.strip()]
    if (plain and len(plain)%2==0 and
        all(re.match(r'^[A-Za-z]',s) and not re.match(r'^(EN|Source)[:：]',s,re.I)
            and not re.search(r'[㐀-鿿	|]',s) for n,s in plain[::2]) and
        all(re.search(r'[㐀-鿿]',s) and not re.search(r'[	|]',s)
            and not re.match(r'^(译文|原文|中文|英文|ZH|Translation)[:：]',s,re.I)
            for n,s in plain[1::2])):
        for (n,left),(_,right) in zip(plain[::2],plain[1::2]):
            yield n,dict(source=left,translation=right)
        return
    section=''
    block=[]
    pending=None
    for n,line in enumerate(text.splitlines(),1):
        s=line.strip()
        if not s:
            continue
        if s.startswith('|') and s.endswith('|'):
            if pending:
                raise ValueError(f'第 {n} 行前缺少译文')
            block.append((n,[c.strip().replace(r'\|','|') for c in re.split(r'(?<!\\)\|',s[1:-1])]))
            continue
        if block:
            yield from table(block,section,True)
            block=[]
        title=re.match(r'^#{1,6}\s+(.+)$',s)
        src=re.match(r'^(?:原文|英文|EN|Source)[:：]\s*(.+)$',s,re.I)
        tgt=re.match(r'^(?:译文|中文|ZH|Translation)[:：]\s*(.+)$',s,re.I)
        if pending:
            if not tgt:
                raise ValueError(f'第 {n} 行应为译文')
            yield pending[0],dict(source=pending[1],translation=tgt[1],section=section)
            pending=None
        elif title:
            section=title[1]
        elif src:
            pending=n,src[1]
        elif line.count('\t')==1 or line.count(' || ')==1:
            if line.count('\t') > 1 or ('\t' in line and ' || ' in line):
                raise ValueError(f'第 {n} 行的分隔符不明确')
            left,right=line.split('\t' if '\t' in line else ' || ')
            yield n,dict(source=left,translation=right,section=section)
        else:
            raise ValueError(f'第 {n} 行无法可靠配对，请保留原件并整理副本')
    if pending:
        raise ValueError(f'第 {pending[0]} 行缺少译文')
    yield from table(block,section,True)


def prefix(key):
    bits=re.split(r'[./:]+',key)
    if len(bits)<2 or not re.search(r'[^\W\d_]',bits[0]):
        return ''
    return bits[0]


def build(path):
    raw=path.read_bytes()
    data=list(parse(raw.decode('utf-8-sig'),path.suffix.lower()))
    if not data:
        raise ValueError('没有完整双语条目')
    counts=Counter(prefix(x.get('key','')) for _,x in data)
    names={'settings':'设置','tutorial':'教程','menu':'菜单','dialog':'对话','help':'帮助','errors':'错误提示','account':'账户','network':'网络'}
    rows,sections,summaries=[],[],[]
    used=set()
    last=None
    start=1
    for i,(line,x) in enumerate(data,1):
        if not all(x.get(f,'').strip() for f in ['source','translation']):
            raise ValueError(f'第 {line} 行缺少原文或译文')
        key=x.get('key','').strip() or f'row-{i:05}'
        if key in used:
            raise ValueError(f'第 {line} 行键重复，请加工作表名等前缀')
        used.add(key)
        group=x.get('section','').strip()
        part=prefix(key)
        if not group and part and counts[part]>=2:
            group=names.get(part.lower(),part)
        if group!=last or (not group and i-start>=30):
            start=i
            last=group
            label=group or re.sub(r'\s+',' ',x['translation']).strip()[:14]
            if not group:
                label=f'{start:03} · {label}'+('…' if len(x['translation'])>14 else '')
            sections.append(label)
            summaries.append('')
        if x.get('summary','').strip():
            if summaries[-1] and summaries[-1]!=x['summary']:
                raise ValueError(f'第 {line} 行的章节摘要与上文冲突')
            summaries[-1]=x['summary']
        versions=[dict(id='v1',name='主译',source='输入文档',text=x['translation'])]
        for j in (1,2):
            if x.get(f'alt{j}','').strip():
                versions.append(dict(id=f'v{j+1}',name=f'备选 {j}',source='输入文档',text=x[f'alt{j}']))
        tags=list(dict.fromkeys(t.strip() for t in re.split(r'[,，\r\n]',x.get('tags','')) if t.strip()))
        rows.append(dict(id=key,group=len(sections)-1,en=x['source'],context=x.get('context',''),
                         sourceRecord=line,versions=versions,selected='v1',approved=None,tags=tags,
                         doubt=False,request=False,comments=[],fresh=False))
    for i,summary in enumerate(summaries):
        if not summary:
            labels=[r['versions'][0]['text'].strip().splitlines()[0][:18] for r in rows if r['group']==i]
            summaries[i]=labels[0]+(' → '+labels[-1] if len(labels)>1 else '')
    digest=hashlib.sha256(raw).hexdigest()
    return dict(format='yiyue/1',id='doc-'+digest[:20],name=path.stem,title='双语审阅',language='und',
                sourceSha256=digest,sections=sections,summaries=summaries,rows=rows)
