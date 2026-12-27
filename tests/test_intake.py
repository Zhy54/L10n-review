"""Run against fresh extractions of the built zip files."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads(path.read_bytes())


def write(path, obj):
    path.write_bytes(json.dumps(obj, ensure_ascii=False).encode())
    return path


class Intake(unittest.TestCase):
    def run_cli(self, script, *args, error=None):
        command = [sys.executable,'-B','-S','-X','utf8',self.scripts/(script+'.py'),*args]
        result = subprocess.run(command,capture_output=True)
        if error:
            self.assertNotEqual(result.returncode,0)
            self.assertIn(error,result.stderr.decode())
        else:
            self.assertEqual(result.returncode,0,result.stderr)
            return json.loads(result.stdout)

    def exercise(self, paired):
        name = 'l10n-review-duet' if paired else 'l10n-review'
        version = read(ROOT/'plugins'/name/'plugin.json')['version']
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp).resolve()
            with zipfile.ZipFile(ROOT/'dist'/f'{name}-{version}.zip') as archive:
                archive.extractall(work)
            self.scripts = work/'skills'/name/'scripts'
            src, cn = work/'source.json', work/'cn.json'
            def generate(numbers):
                items = [dict(key=f'{n:03}',source=f'OK {n}\nNext',section=str((n-1)//6+1),
                              summary='检查每项。'*60) for n in numbers]
                write(src,items)
                write(cn,{x['key']:'确定\n下一步' for x in items})
            generate([1] if paired else range(1,9))
            project = work/('book.duiye' if paired else 'book.yiyue')
            flags = ['--original',cn]
            if paired:
                flags += ['-','--columns','en=英文','zh-CN=简中','zh-TW=台湾繁中']
            info = self.run_cli('intake',src,project,*flags,'--lang','zh-CN')
            if paired:
                self.assertEqual(read(project/'project.json')['columns'][2]['label'],'台湾繁中')
                row = '001@zh-TW'
                self.assertEqual(read(project/'reviews.json')['rows'][1]['versions'][0]['text'],'')
            else:
                state = read(project/'reviews.json')
                for r in state['rows']:
                    r['approved']='v1'
                state['rows'][0]['versions'].append(dict(id='v2',text='本人修订',name='我的修订',source='我'))
                state['rows'][0].update(approved='v2',selected='v2')
                write(project/'reviews.json',state)
                write(project/'comments.json',{'row:001':[dict(text='保留',target='v2',by='我',authorId='owner')]})
                generate(range(9,38))
                old = project
                project = work/'expanded.yiyue'
                args = (src,project,*flags,'--extend',old)
                write(cn,{'009':'仅一项'})
                self.run_cli('intake',*args,error='Missing original')
                self.assertFalse(project.exists())
                generate(range(9,38))
                info = self.run_cli('intake',*args)
                self.assertEqual(info['rows'],37)
                rows = read(project/'reviews.json')['rows']
                self.assertEqual(rows[:8],state['rows'])
                self.assertEqual(read(old/'reviews.json'),state)
                self.assertEqual(read(old/'comments.json'),read(project/'comments.json'))
                self.assertTrue(all(not r['fresh'] and r['versions'][0]['text']=='确定\n下一步' for r in rows[8:]))
                row='009'
            event = dict(id=row,author=dict(id='tester',name='Tester',type='assistant'),
                         eventId='rev1',text='与菜单用语一致',candidate='確定' if paired else '确认\n下一步',recommended=True)
            batch = work/'batch.json'
            def submit(events,error=None):
                write(batch,dict(id=info['id'],format='yiyue/reply-1',replies=events))
                return self.run_cli('reply',project,batch,'--apply',error=error)
            submit([event,dict(event,text='')],'missing text')
            submit([event,dict(event,eventId='bad',doubtTarget='v99')],'existing version')
            self.assertEqual(read(project/'replies.json')['replies'],[])
            events=[event] if paired else [event,dict(event,id='001',target='v2',text='保留本人用语',eventId='feedback')]
            if not paired:
                del events[1]['candidate']
            self.assertEqual(submit(events)['appended'],len(events))
            self.assertEqual(submit(events)['appended'],0)
            submit([dict(event,text='不同意见')],'reused')
            if os.getenv('REVIEW_BROWSER'):
                self.browse(project,src,cn)
                saved=read(project/'reviews.json')['rows']
                self.assertEqual(saved[1 if paired else 8]['versions'][1]['text'],event['candidate'])
                self.assertEqual(saved[1 if paired else 0]['approved'],'v2')
                self.assertEqual(self.run_cli('reply',project)['receivedNamed'],len(events))

    def browse(self, project, src, cn, mode='feedback'):
        with subprocess.Popen([sys.executable,'-B',self.scripts/'server.py',project,'--no-browser'],
                              stdout=subprocess.PIPE) as server:
            try:
                url=server.stdout.readline().decode().strip()
                self.run_cli('intake',src,project.with_name('copy'+project.suffix),'--original',cn,
                             *(['-'] if project.suffix=='.duiye' else []),'--extend',project,error='busy')
                subprocess.run(['node',ROOT/'tests/browser.cjs',str(project),mode],input=url.encode(),
                               check=True,timeout=45)
            finally:
                server.terminate()

    def test_one(self):
        self.exercise(False)

    def test_pair(self):
        self.exercise(True)

    def extract(self, work, name):
        version = read(ROOT/'plugins'/name/'plugin.json')['version']
        with zipfile.ZipFile(ROOT/'dist'/f'{name}-{version}.zip') as archive:
            archive.extractall(work)
        self.scripts = work/'skills'/name/'scripts'

    def test_bulk(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp).resolve()
            self.extract(work,'l10n-review-duet')
            keys = [f'menu.item{i}' for i in range(986)]
            src = write(work/'src.json',[dict(key=k,source='Open '+k) for k in keys])
            cn = write(work/'cn.json',{k:'打开 '+k for k in keys})
            tw = write(work/'tw.json',{k:'開啟 '+k for k in keys})
            book = work/'menu.duiye'
            args = (src,book,'--original',cn,'-','--lang','zh-CN','--columns',
                    'en=英文','zh-CN=简中','zh-TW=繁中','--translations')
            self.run_cli('intake',*args,tw,'-',error='already has an original')
            self.assertFalse(book.exists())
            info = self.run_cli('intake',*args,'-',tw)
            self.assertEqual((info['translations'],info['gaps']),(986,0))
            rows = read(book/'reviews.json')['rows']
            for key,a,b in zip(keys,rows[::2],rows[1::2],strict=True):
                self.assertEqual(a['versions'][0]['text'],'打开 '+key)
                self.assertEqual([v['text'] for v in b['versions']],['','開啟 '+key])
                self.assertEqual(b['selected'],'v2')
                self.assertFalse(b['fresh'] or b['approved'] or b.get('opinions'))
            self.assertEqual(read(book/'comments.json'),{})
            result = self.run_cli('reply',book)
            self.assertEqual((result['logged'],result['receivedNamed'],result['emptyFresh']),(0,0,0))
            events = [dict(id=k+'@zh-TW',author=dict(id='tester',name='Tester',type='assistant'),
                           eventId='test',target='v2',text='Already checked',recommended=True) for k in keys]
            batch = write(work/'batch.json',dict(id=info['id'],format='yiyue/reply-1',replies=events))
            audit = self.run_cli('reply',book,batch)['batch']
            self.assertEqual((audit['maxIdentical'],len(audit['warnings'])),(986,2))
            self.assertFalse(read(book/'replies.json')['replies'])
            index=self.run_cli('reply',book,'--index')['index']
            self.assertEqual((len(index),index[-1]['key'],index[-1]['side']),(1972,keys[-1],2))
            if os.getenv('REVIEW_BROWSER'):
                self.browse(book,src,cn,'bulk')

    def test_history(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp).resolve()
            self.extract(work,'l10n-review')
            old = work/'prior.yiyue'
            old.mkdir()
            write(old/'project.json',dict(id='prior',sourceSha256='abc',reviews='reviews.json',replies='replies.json'))
            source = [dict(key=str(i),source=f'Source {i}') for i in range(37)]
            original = {str(i):('' if i < 8 else '原译') for i in range(37)}
            rows = [dict(id=x['key'],en=x['source'],versions=[dict(id='v1',text='译文',name='主译')],
                         approved='v1' if i<8 else None,selected='v1',comments=[])
                    for i,x in enumerate(source)]
            rows[4]['versions'].append(dict(id='revision',name='我的修订 1',text='本人原句',**{'from':'v1'}))
            rows[4].update(approved='revision',selected='revision',comments=[dict(by='我',target='revision',text='请保留')])
            file=write(old/'reviews.json',dict(id='prior',sourceSha256='abc',format='yiyue/1',rows=rows))
            before=file.read_bytes()
            book=work/'restored.yiyue'
            args=(work/'src.json',book,'--lang','zh-CN','--original',write(work/'cn.json',original),'--history',old)
            write(args[0],source[:4]+[dict(key='4',source='Changed')]+source[5:])
            self.run_cli('intake',*args,error='Source changed')
            self.assertFalse(book.exists())
            write(args[0],source)
            info=self.run_cli('intake',*args)
            self.assertEqual(info['history']['approved'],8)
            result=self.run_cli('reply',book,'--row','4','--row','8')
            human, untouched=result['records']
            self.assertEqual([x['text'] for x in human['versions']],['','译文','本人原句'])
            self.assertEqual(human['versions'][2]['from'],'v2')
            self.assertEqual((human['approved'],human['selected'],human['comments'][0]['target']),('v3',)*3)
            self.assertEqual(len(untouched['versions']),1)
            self.assertIsNone(untouched['approved'])
            self.assertEqual(before,file.read_bytes())
            self.assertEqual(self.run_cli('reply',book)['approved'],8)
            if os.getenv('REVIEW_BROWSER'):
                self.browse(book,args[0],args[5],'history')
