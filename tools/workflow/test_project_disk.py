"""Exercise the same isolated command used by a project checkup."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[2] / 'skills/ff-review/scripts/project_disk.py'


def scan(root, *args):
    return json.loads(subprocess.check_output(
        [sys.executable, '-I', '-B', '-S', str(SCRIPT), str(root), *args]))


class ProjectDiskTests(unittest.TestCase):
    def test_ignored_nested_files_and_bounded_scan(self):
        with tempfile.TemporaryDirectory() as base:
            root = Path(base)
            deep = root / '.local' / 'tiles' / 'old'
            deep.mkdir(parents=True)
            (root / '.gitignore').write_bytes(b'.local/')
            (deep / 'private').write_bytes(bytes(8192))
            (root / '.local' / 'receipt').write_bytes(bytes(80))
            before = list(root.rglob('*'))
            result = scan(root)
            self.assertEqual(result['logical_bytes'], 8279)
            self.assertEqual(result['top_level_logical_bytes']['.local'], 8272)
            self.assertEqual(result['largest_direct_logical_bytes'][str(deep.relative_to(root))], 8192)
            self.assertNotIn('private', str(result))
            self.assertFalse(result['partial'])
            self.assertIsInstance(result['free_bytes'], int)
            limited = scan(root, '--limit', '0')
            self.assertTrue(limited['partial'])
            self.assertIsNone(limited['logical_bytes'])
            self.assertCountEqual(before, root.rglob('*'))

    def test_shared_file_and_external_link(self):
        with tempfile.TemporaryDirectory() as base:
            root = Path(base) / 'project'
            root.mkdir()
            (root / 'one').write_bytes(b'abc')
            os.link(root / 'one', root / 'two')
            (Path(base) / 'outside').write_bytes(bytes(1024))
            if os.name == 'nt':
                import _winapi
                _winapi.CreateJunction(base, str(root / 'loop'))
            else:
                (root / 'loop').symlink_to(base)
            result = scan(root)
            self.assertEqual(result['logical_bytes'], 3)
            self.assertEqual(result['duplicate_links'], 1)
            self.assertEqual(result['excluded'], 1)
            self.assertTrue(result['partial'])


if __name__ == '__main__':
    unittest.main()
