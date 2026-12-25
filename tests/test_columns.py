"""Regression tests for paired column metadata and translation order."""
from pathlib import Path
import json
import subprocess
import sys
import tempfile
import unittest

CLI = (Path(__file__).resolve().parents[1] / "plugins/l10n-review-duet"
       / "skills/l10n-review-duet/scripts/duiye.py")


def prepare(src, *args):
    return subprocess.run([sys.executable, "-B", "-S", "-X", "utf8", CLI, src,
                           "--prepare", *args], check=True, capture_output=True)


class ColumnTest(unittest.TestCase):
    def test_reordered_tags_and_resume(self):
        with tempfile.TemporaryDirectory() as td:
            src = Path(td) / "menu.tsv"
            src.write_text("key\tpt-PT\ten\tpt-BR\ntrain\tComboio\tTrain\tTrem\n", encoding="utf8")
            prepare(src, "--columns", "en=English", "pt-BR=Português (Brasil)",
                    "pt-PT=Português (Portugal)", "--lang", "zh-TW")
            folder = Path(str(src) + ".duiye")
            cfg = folder / "project.json"
            self.assertEqual([c["tag"] for c in json.loads(cfg.read_bytes())["columns"]],
                             ["en", "pt-BR", "pt-PT"])
            before = cfg.read_bytes()
            rows = json.loads((folder / "reviews.json").read_bytes())["rows"]
            self.assertEqual([r["versions"][0]["text"] for r in rows], ["Trem", "Comboio"])
            prepare(src)
            prepare(folder, "--lang", "en")
            self.assertEqual(before, cfg.read_bytes())
            with self.assertRaises(subprocess.CalledProcessError):
                prepare(folder, "--columns", "English", "Portuguese", "Portuguese")
            self.assertEqual(before, cfg.read_bytes())

    def test_relabel_legacy_slots(self):
        with tempfile.TemporaryDirectory() as td:
            src = Path(td) / "menu.tsv"
            src.write_text("key\ten\tzh-CN\tzh-TW\nopen\tOpen\tOuvrir\t開く\n", encoding="utf8")
            prepare(src)
            folder = Path(str(src) + ".duiye")
            paths = [folder / f for f in ("reviews.json", "replies.json", "appearance.json")]
            before = [f.read_bytes() for f in paths]
            prepare(folder, "--columns", "en=英语", "fr=法语", "ja=日语")
            prepare(folder)
            self.assertEqual(before, [f.read_bytes() for f in paths])
            cfg = json.loads((folder / "project.json").read_bytes())
            self.assertEqual([c["label"] for c in cfg["columns"]], ["英语", "法语", "日语"])
