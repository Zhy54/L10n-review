"""Run python tools/package.py, then python -m unittest discover -s tests."""
from pathlib import Path
import json
import runpy
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def load(path):
    return json.loads(path.read_bytes())


class Release(unittest.TestCase):
    def check_plugin(self, name, script, suffix, text, count):
        source = ROOT / "plugins" / name
        version = load(source / "plugin.json")["version"]
        with tempfile.TemporaryDirectory() as folder:
            work = Path(folder) / "Review 稿件"
            with zipfile.ZipFile(ROOT / "dist" / f"{name}-{version}.zip") as archive:
                self.assertIsNone(archive.testzip())
                archive.extractall(work)
                for path in archive.namelist():
                    self.assertEqual((work / path).read_bytes(), (source / path).read_bytes())
            self.assertEqual((work / "LICENSE").read_bytes(), (ROOT / "LICENSE").read_bytes())
            skill = work / "skills" / name
            self.assertEqual(load(work / ".codex-plugin/plugin.json")["name"], name)
            self.assertIn("--lang", (skill / "SKILL.md").read_text("utf8"))
            cli = [sys.executable, "-S", "-B", "-X", "utf8", str(skill / "scripts" / script)]
            for lang in ("en", "zh-CN", "zh-TW"):
                with self.subTest(lang=lang):
                    src = Path(folder) / (lang + ".tsv")
                    src.write_bytes(text.encode())
                    project = Path(str(src) + suffix)
                    subprocess.run([*cli, src, "--prepare", "--lang", lang], check=True, capture_output=True)
                    original = (project / "reviews.json").read_bytes()
                    rows = json.loads(original)["rows"]
                    self.assertEqual(len(rows), count)
                    self.assertTrue(all(r["approved"] is None for r in rows))
                    subprocess.run([*cli, project, "--prepare"], check=True, capture_output=True)
                    self.assertEqual(load(project / "appearance.json")["locale"], lang)
                    self.assertEqual((project / "reviews.json").read_bytes(), original)
                    self.assertEqual(src.read_bytes(), text.encode())
                    if suffix == ".duiye":
                        self.assertEqual([r["language"] for r in rows], ["zh-CN", "zh-TW"])
                        render = runpy.run_path(str(skill / "scripts/language.py"))["paired_ui"]
                        assets = skill / "assets"
                        code = render(assets, lang, (assets / "joint.js").read_text("utf8"))
                        expected = {"en": "Export review lists", "zh-TW": "匯出審閱清單", "zh-CN": "导出审阅清单"}
                        self.assertIn(expected[lang], code)
                        self.assertNotIn("__REVIEW_", code)

    def test_review(self):
        self.check_plugin("l10n-review", "yiyue.py", ".yiyue",
                          "source\ttranslation\nOpen\tOuvrir\n", 1)

    def test_duet(self):
        self.check_plugin("l10n-review-duet", "duiye.py", ".duiye",
                          "key\ten\tzh-CN\tzh-TW\nsave\tSave\t保存\t儲存\n", 2)
