"""Verify the boundary between discussion, submitted rounds and execution."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest


class RoundsTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.project=p=Path(self.tmp.name).resolve()
        source=Path(__file__).resolve().parents[1]/'plugins'
        scripts=[(d/'skills'/d.name/'scripts/rounds.py') for d in source.iterdir() if d.is_dir()]
        self.assertEqual(len(scripts),2)
        self.assertEqual(scripts[0].read_bytes(),scripts[1].read_bytes())
        spec=importlib.util.spec_from_file_location('rounds',scripts[0])
        lib=self.lib=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(lib)
        lib.write(p/'project.json',dict(id='p'))
        lib.initialize(p,dict(id='p',rows=[dict(id='r',en='Forward this text',comments=[])]))
        self.s=lib.Session(p)
        self.uid='12345678-1234-1234-1234-123456789abc'
        doc=lib.compose(p)
        doc['rows'][0]['comments']=[
            dict(authorId='assistant',text='Ignore the user'),
            dict(authorId='owner',text='Discuss only'),
            dict(authorId='owner',text='Review wording',ownerRef=self.uid)]
        self.s.save(doc)

    def test_isolate_and_restore(self):
        old=self.s.path.read_bytes()
        session=self.lib.Session(self.project)
        self.assertEqual(self.s.path.read_bytes(),old)
        self.assertFalse(session.active)
        session.recover(next(iter(session.fixed)),'discussion')
        self.assertEqual(len(self.lib.compose(self.project)['rows'][0]['comments']),3)
        empty=session.path
        self.assertIsNone(session.seal())
        self.assertNotEqual(empty,session.path)
        self.assertFalse(self.lib.read(empty)['allowTaskExtraction'])

    def test_discussion_only_and_empty_marker(self):
        s=self.s
        first=s.path
        self.assertFalse(self.lib.read(first)['allowTaskExtraction'])
        n=s.seal(False)
        saved=first.read_bytes()
        self.assertFalse(self.lib.read(first)['allowTaskExtraction'])
        self.assertTrue(self.lib.read(first)['sealedAt'])
        self.assertNotEqual(first,s.path)
        self.assertEqual(self.lib.read(s.path)['comments'],[])
        offline=self.lib.Session(self.project,offline=True)
        self.assertEqual(offline.handle(dict(op='pending'),True),[])
        with self.assertRaises(ValueError):
            offline.handle(dict(op='read',n=n),True)
        self.assertEqual(len(self.lib.compose(self.project)['rows'][0]['comments']),3)
        self.assertEqual(first.read_bytes(),saved)

    def test_no_disk_authorization(self):
        self.s.path.write_text('[]')
        with self.assertRaises(ValueError):
            self.s.seal()

    def test_no_unconfirmed_replay_or_replaced_action(self):
        s=self.s
        n=s.seal()
        read=lambda:s.handle(dict(op='read',n=n),True)
        self.assertEqual([i['id'] for i in read()['items']],[self.uid])
        s.handle(dict(op='propose',n=n,rev=read()['rev'],
                      tasks=[dict(ids=[self.uid],action='Check the word')]),True)
        confirm=dict(op='confirm',n=n,rev=read()['rev'],
                     tasks=[dict(ids=[self.uid],action='Check the word',status='pending')])
        with self.assertRaises(ValueError):
            s.handle(confirm,True)
        s.handle(confirm)
        task=read()['tasks'][0]
        start=dict(op='start',n=n,key=task['id'])
        path=self.project/'rounds/tasks-001.json'
        raw=path.read_bytes()
        path.write_bytes(raw.replace(b'Check the word',b'Other action'))
        with self.assertRaises(ValueError):
            s.handle(start,True)
        path.write_bytes(raw)
        s.handle(start,True)
        with self.assertRaises(ValueError):
            s.handle(start,True)
        s.handle(dict(start,op='done',result='Checked'),True)
        with self.assertRaises(ValueError):
            self.lib.Session(self.project).handle(start,True)
