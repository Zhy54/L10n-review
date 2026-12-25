"""Exercise both launchers without opening a real browser or exposing a URL."""
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
PROBE = """
from http.server import ThreadingHTTPServer
from unittest.mock import patch
from pathlib import Path
import runpy, sys

mode = sys.argv.pop(1)
sys.argv.pop(0)
sys.path.insert(0, str(Path(sys.argv[0]).parent))
with (
    patch('webbrowser.open', return_value=mode == 'desktop') as browser,
    patch.object(ThreadingHTTPServer, 'serve_forever') as serve,
    patch('secrets.token_urlsafe', return_value='private-test-token'),
):
    try:
        runpy.run_path(sys.argv[0], run_name='__main__')
    except SystemExit as exc:
        if mode != 'unavailable' or 'Could not open' not in str(exc):
            raise
        serve.assert_not_called()
    else:
        assert mode != 'unavailable'
        serve.assert_called_once()
    if mode == 'manual':
        browser.assert_not_called()
    else:
        browser.assert_called_once()
        assert browser.call_args.args[0].endswith('/private-test-token/')
"""


class LaunchTest(unittest.TestCase):
    def test_browser_link_stays_local(self):
        for name, entry, sample in (
            ('l10n-review', 'yiyue', 'Fieldnotes.tsv'),
            ('l10n-review-duet', 'duiye', 'Reading.tsv'),
        ):
            plugin = ROOT / 'plugins' / name
            script = plugin / 'skills' / name / 'scripts' / (entry + '.py')
            with tempfile.TemporaryDirectory() as td:
                source = Path(td) / sample
                source.write_bytes((plugin / 'examples' / sample).read_bytes())
                for mode in ('desktop', 'unavailable', 'manual'):
                    with self.subTest(name=name, mode=mode):
                        args = [sys.executable, '-B', '-S', '-X', 'utf8', '-c',
                                PROBE, mode, script, source]
                        if mode == 'manual':
                            args.append('--no-browser')
                        result = subprocess.run(args, cwd=td, capture_output=True, timeout=15)
                        self.assertEqual(result.returncode, 0, result.stderr)
                        self.assertNotIn(b'private-test-token', result.stderr)
                        self.assertEqual(b'private-test-token' in result.stdout, mode == 'manual')
