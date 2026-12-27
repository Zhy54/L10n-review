"""Exercise the packaged workflow in disposable project folders, including the real UI when configured."""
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


def write(path, data):
    path.write_text(json.dumps(data,ensure_ascii=False),encoding='utf-8')
    return path


class Research(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name).resolve()

    def kit(self, paired, lang='zh-CN'):
        self.paired = paired
        name = 'l10n-review-duet' if paired else 'l10n-review'
        version = read(ROOT/'plugins'/name/'plugin.json')['version']
        with zipfile.ZipFile(ROOT/'dist'/f'{name}-{version}.zip') as z:
            z.extractall(self.work/'kit')
        self.scripts = self.work/'kit'/'skills'/name/'scripts'
        self.book = self.work/('藏书.duiye' if paired else '藏书.yiyue')
        self.row = 'file.archive@zh-CN' if paired else 'file.archive'
        self.data = [dict(key='file.archive',source='Archive',section='Actions'),
                     dict(key='file.move',source='Archive',section='Actions'),
                     dict(key='menu.info',source='Archive',section='Places'),
                     dict(key='menu.go',source='Open archive',section='Places'),
                     dict(key='count',source='Move {count} files\nNext'),
                     dict(key='unknown',source='No names'),
                     dict(key='__proto__',source='Portrait'),
                     dict(key='accents',source='Search'),
                     *[dict(key='text.'+str(i),source='Label '+str(i)) for i in range(45)],
                     dict(key='file.last', source='Archive later')]
        self.source = write(self.work/'src.json',self.data)
        self.cn = {x['key']:'Texte '+str(i) for i,x in enumerate(self.data)}
        self.cn.update({'file.archive':'Supprimer','file.move':'Archiver','menu.info':'Archives',
                        'menu.go':'Voir les archives','count':'Déplacer', 'unknown':'', '__proto__':'Portrait',
                        'file.last':'Archiver plus tard'})
        self.original = write(self.work/'orig.json',self.cn)
        self.tracks = [self.original]
        self.new = [write(self.work/'new.json',dict(unknown='Pas de noms'))]
        self.import_opts = ['--lang',lang]
        if paired:
            self.tracks.append('-')
            self.new.append(write(self.work/'tw.json',{x['key']:'格納' for x in self.data}))
            self.import_opts+=['--columns','en=English','fr=Français','ja=日本語']
        else:
            self.import_opts+=['--target','fr=Français']
        self.fixture = dict(product='Papier',version='1.1',sources=[
            dict(id='help',title='使用说明 · 移入归档',location='Guide § 3 <img src=x onerror=alert(1)>',
                 summary='归档后的文件可以恢复。')],
            notes=[dict(kind='product',title='离线收纳文件',text='用户按文件夹整理文档。',basis='observed',sources=['help']),
                   dict(kind='context',title='菜单执行的是归档动作',text='文件之后可以恢复。',basis='observed',
                        keys=['file.archive'],sources=['help'],side=1),
                   dict(kind='style',title='采用动词',text='菜单动作要简明。',basis='inferred',scope='file.'),
                   dict(kind='issue',title='可能误译为删除',text='核对会不会移除文件。',basis='pending',keys=['file.archive'],side=1),
                   dict(kind='prompt',title='短句',text='操作按钮用短句。',basis='inferred',scope='menu.')])
        if paired:
            self.fixture['notes'].append(dict(kind='context',title='日语侧用例',text='確認',basis='pending',side=2,scope='file.'))
        self.report = write(self.work/'brief.json',self.fixture)
        self.terms = self.work/'terms.csv'
        self.terms.write_text('source,translation,side,context,scope,keys,sources\n'
                              'Archive,Archiver,1,"动作, 可撤销",file.,file.archive,help\n'
                              'Archive,Archives,1,位置,menu.,,help\n'
                              'Files,Fichiers,1,数量,,count,help\n'+
                              ('Archive,格納,2,日文,file.,,help\n' if paired else ''),encoding='utf-8-sig')
        self.memory = write(self.work/'past.json',[
            dict(side=1,key='old.key',source='Archive',translation='Archiver',origin='归档菜单 0.9')])
        self.previous = write(self.work/'previous.json',{'file.archive':'Remove','menu.info':'Archive','prior.deleted':'Old'})
        self.materials = ['--research',self.report,'--terms',self.terms,'--previous-source',self.previous,'--memory',self.memory]
        self.intake = [self.source,self.book,'--original',*self.tracks,'--translations',*self.new,*self.import_opts]

    def cli(self, command, *args, reject=''):
        proc = subprocess.run([sys.executable,'-B','-S','-X','utf8',self.scripts/(command+'.py'),*args],
                              capture_output=True,timeout=25)
        if reject:
            self.assertNotEqual(proc.returncode,0)
            self.assertIn(reject,proc.stderr.decode())
            self.assertNotIn('Traceback',proc.stderr.decode())
            return
        self.assertEqual(proc.returncode,0,proc.stderr.decode())
        return json.loads(proc.stdout)

    def exercise(self,paired):
        self.kit(paired)
        output = self.work/'scan.json'
        params = ['scan',self.source,'--original',*self.tracks,*self.materials,'--out',output]
        info = self.cli('research',*params)
        self.assertEqual(info['coverage'][0]['missing'],1)
        self.assertEqual(info['newTerms'],0)
        before = output.read_bytes()
        self.cli('research',*params,reject='exists')
        self.assertEqual(output.read_bytes(),before)
        scan = read(output)
        self.assertEqual(scan['removed'],['prior.deleted'])
        self.assertEqual(scan['compared'],2)
        self.assertIn(dict(source='Archive',count=5),scan['frequent'])
        archive = scan['frequent'].index(dict(source='Archive',count=5))
        choices = scan['phraseExamples'][archive]
        self.assertTrue(any(x['kind']=='past' and x['translation']=='Archiver' for x in choices))
        self.assertEqual({x['side'] for x in choices},{1})
        self.assertFalse(any(x['translation']=='Voir les archives' for x in choices))
        self.assertEqual({'changed','variants','history','term'},{x['kind'] for x in scan['flags'][self.row]})
        self.assertEqual(scan['counts']['placeholder'],1)
        self.assertEqual(scan['counts']['breaks'],1)
        self.assertEqual(scan['counts']['identical'],1)
        entry = self.cli('intake',*self.intake,*self.materials)
        self.assertEqual(entry['research']['newTerms'],4 if paired else 3)
        self.assertEqual(entry['research']['counts'],scan['counts'])
        totals = self.cli('research','show',self.book,'--summary')
        self.assertEqual(totals['glossary'][0]['status'],{'open':3})
        if not paired:
            self.assertEqual((totals['targetLabel'],totals['language']),('Français','fr'))
        self.assertEqual(read(self.book/'comments.json'),{})
        self.assertEqual(read(self.book/'replies.json')['replies'],[])
        doc = read(self.book/'reviews.json')
        self.assertTrue(all(not x['approved'] and not x['fresh'] for x in doc['rows']))
        self.assertTrue(all(x['status']=='open' and not x['history'] and not x['comments']
                            for book in doc['glossaries'] for x in book['terms']))
        self.assertEqual(doc['glossaries'][0]['terms'][0]['keys'],[self.row])
        self.assertEqual(doc['glossaries'][0]['terms'][0]['context'],'动作, 可撤销')
        view = self.cli('research','show',self.book,'--row',self.row)
        self.assertEqual(view['original'],'Supprimer')
        self.assertEqual(len(view['glossary']),1)
        self.assertEqual(len(view['report']['notes']),4)
        self.assertEqual(len(view['report']['memory']),1)
        self.assertEqual(len(view['variants']),3)
        self.assertEqual(view['glossary'][0]['translation'],'Archiver')
        if paired:
            right = self.cli('research','show',self.book,'--row','file.archive@zh-TW')
            self.assertEqual(right['columns'][2],dict(label='日本語',tag='ja'))
            self.assertEqual(right['original'],'')
            self.assertEqual(right['initialTranslation'],'格納')
            self.assertEqual(right['selected'],'v2')
            self.assertIsNone(right['approvedText'])
            self.assertEqual([x['translation'] for x in right['glossary']],['格納'])
            self.assertEqual(right['report']['memory'],[])
            self.assertEqual(len(right['report']['notes']),3)
            self.assertFalse(any(x['kind']=='term' for x in right['flags']))
        self.assertEqual(self.cli('reply',self.book)['logged'],0)
        # A new key extends the scope of evidence without changing the initial records.
        added = self.work/('extended'+self.book.suffix)
        write(self.source,[dict(key='file.extend',source='Archive')])
        write(self.original,{'file.extend':'Archiver'})
        self.cli('intake',self.source,added,'--original',*self.tracks,'--extend',self.book)
        after = self.cli('research','show',added,'--row','file.extend'+('@zh-CN' if paired else ''))
        self.assertEqual(len(after['glossary']),1)
        self.assertEqual(len(after['report']['notes']),2)
        self.assertEqual(read(added/'reviews.json')['rows'][:len(doc['rows'])],doc['rows'])
        self.assertEqual(read(self.book/'reviews.json'),doc)
        self.assertNotEqual(read(added/'research.json')['binding'],read(self.book/'research.json')['binding'])

    def test_single_import(self):
        self.exercise(False)

    def test_two_target_import(self):
        self.exercise(True)

    def test_flat_resource_maps_and_duplicates(self):
        self.kit(False)
        write(self.source,{x['key']:x['source'] for x in self.data})
        self.assertEqual(self.cli('research','scan',self.source,'--original',self.original)['entries'],len(self.data))
        self.cli('intake',*self.intake,*self.materials)
        self.assertEqual([r['id'] for r in read(self.book/'reviews.json')['rows']],list(self.cn))
        for data,error in [(b'{"key":"A","key":"B"}','Duplicate JSON'),(b'{"key":{"a":"B"}}','flat source')]:
            self.source.write_bytes(data)
            self.cli('research','scan',self.source,'--original',self.original,reject=error)

    def test_aliases_full_terms_and_boundaries(self):
        self.kit(False)
        terms = write(self.work/'alias.json',[
            dict(source='Not a substring',aliases=['archive'],translation='Archiver',scope='file.'),
            dict(source='Arc',translation='Arc'),
            dict(source='C++',aliases=['C#.NET','{count}'])])
        self.cli('intake',*self.intake,'--terms',terms)
        report = self.cli('research','show',self.book)
        hits = report['scan']['termHits']
        self.assertEqual(hits[0]['rows'],['file.archive','file.move','file.last'])
        self.assertEqual(hits[1]['rows'],[])
        self.assertEqual(hits[2]['rows'],['count'])
        self.assertEqual(report['scan']['unmatched'],[dict(source='Arc',side=1,scope='')])
        self.assertEqual(self.cli('research','show',self.book,'--summary')['unmatched'],report['scan']['unmatched'])
        self.cli('research','attach',self.book,self.work/'bad.yiyue',
                 '--terms',write(terms,[dict(source='A',aliases='B')]),reject='aliases')

    def test_invalid_inputs_never_publish_a_project(self):
        self.kit(True)
        for case,fragment in [
            (dict(terms=[dict(source='Name')]),'side'),
            (dict(terms=[dict(source='Name',side=True)]),'side'),
            (dict(terms=[dict(source='Name',side=2,status='final')]),'fields'),
            (dict(terms=[dict(source='Name',side=2,scope='outside.')]),'scope'),
            (dict(terms=[dict(source='Name',side=1,sources=['absent'])]),'sources'),
            (dict(terms=[dict(source='Name',side=1,keys=['absent'])]),'keys'),
            (dict(notes=[dict(kind='product',title='App',text='Test',basis='observed')]),'sources')]:
            with self.subTest(fragment=fragment):
                self.cli('intake',*self.intake,'--research',write(self.report,case),reject=fragment)
                self.assertFalse(self.book.exists())
        self.terms.write_bytes(b'source,source,side\nA,B,1\n')
        self.cli('intake',*self.intake,'--terms',self.terms,reject='CSV')
        self.assertFalse(self.book.exists())

    def test_copy_add_repeat_and_detect_mixup(self):
        self.kit(False)
        self.cli('intake',*self.intake)
        before = read(self.book/'reviews.json')
        copy = self.work/'with evidence.yiyue'
        again = self.work/'again.yiyue'
        self.cli('research','attach',self.book,copy,*self.materials)
        self.assertEqual(before,read(self.book/'reviews.json'))
        self.assertNotIn('glossaries',before)
        self.assertEqual(read(copy/'reviews.json')['rows'],before['rows'])
        second = self.cli('research','attach',copy,again,*self.materials)
        self.assertEqual(second['research']['newTerms'],0)
        self.assertEqual((copy/'reviews.json').read_bytes(),(again/'reviews.json').read_bytes())
        self.assertEqual((copy/'research.json').read_bytes(),(again/'research.json').read_bytes())
        self.cli('research','attach',copy,again,*self.materials,reject='separate')
        write(again/'research.json',{'projectId':'foreign'})
        self.cli('research','show',again,reject='Research file changed')
        self.cli('research','attach',again,self.work/'broken.yiyue',*self.materials,reject='Research file changed')
        self.assertFalse((self.work/'broken.yiyue').exists())

    @unittest.skipUnless(os.getenv('REVIEW_BROWSER'),'Set REVIEW_BROWSER for headless integration')
    def test_research_ui(self):
        for paired,lang in ((False,'zh-CN'),(True,'zh-CN'),(False,'zh-TW'),(True,'en')):
            with self.subTest(paired=paired,lang=lang):
                root = self.work
                self.work = root/(str(paired)+lang)
                self.work.mkdir()
                try:
                    self.kit(paired,lang)
                    self.cli('intake',*self.intake,*self.materials)
                    with subprocess.Popen([sys.executable,'-B',self.scripts/'server.py',self.book,'--no-browser'],
                                          stdout=subprocess.PIPE) as server:
                        try:
                            url = server.stdout.readline().decode().strip()
                            self.assertTrue(url.startswith('http://127.0.0.1:'))
                            copy = self.work/('copy'+self.book.suffix)
                            self.cli('research','attach',self.book,copy,*self.materials,reject='busy')
                            subprocess.run(['node',ROOT/'tests'/'research.cjs',str(paired),lang],
                                           input=url.encode(),timeout=65,check=True)
                        finally:
                            server.terminate()
                    if lang=='zh-CN':
                        self.assertEqual(self.cli('research','show',self.book,'--row',self.row)['glossary'],[])
                        remaining = 'file.move'+('@zh-CN' if paired else '')
                        before = self.cli('research','show',self.book,'--row',remaining)
                        self.assertEqual(before['projectPrompts'][0]['text'],'核对归档后的恢复操作。')
                        other='menu.info'+('@zh-CN' if paired else '')
                        self.assertFalse(self.cli('research','show',self.book,'--row',other)['projectPrompts'])
                        if paired:
                            self.assertFalse(self.cli('research','show',self.book,'--row','file.move@zh-TW')['projectPrompts'])
                        self.assertEqual(before['glossary'][0]['status'],'final')
                        self.assertEqual(before['glossary'][0]['translation'],'Classer')
                        self.assertFalse(read(self.book/'replies.json')['replies'])
                        self.assertEqual(self.cli('reply',self.book)['approved'],0)
                        terms = write(self.work/'extra.json',[
                            dict(source='Archive',side=1,scope='file.',translation='Change'),
                            dict(source='Label',side=1,translation='Étiquette')])
                        self.cli('research','attach',self.book,copy,'--terms',terms)
                        after = self.cli('research','show',copy,'--row',remaining)
                        self.assertEqual(after['glossary'],before['glossary'])
                        self.assertEqual(len(after['report']['terms']),2)
                        book = read(copy/'reviews.json')['glossaries'][0]
                        self.assertEqual(len(book['terms'][0]['history']),1)
                        self.assertTrue(book['terms'][0]['checks'])
                finally:
                    self.work = root

