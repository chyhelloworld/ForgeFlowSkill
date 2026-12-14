"""Exercise the same isolated command used by a project checkup."""
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[2] / 'skills/ff-review/scripts/project_disk.py'


def scan(root, *args):
    return json.loads(subprocess.check_output(
        [sys.executable, '-I', '-B', '-S', str(SCRIPT), str(root), *args]))


class ProjectDiskTests(unittest.TestCase):
    def test_root_stops_at_first_link(self):
        measure = runpy.run_path(str(SCRIPT))['measure']
        with tempfile.TemporaryDirectory() as base:
            parent = Path(base).resolve()
            link = parent / 'link'
            target = parent / 'real'
            (target / 'child').mkdir(parents=True)
            if os.name == 'nt':
                import _winapi
                _winapi.CreateJunction(str(target), str(link))
            else:
                link.symlink_to(target)
            for root in (link / 'child', link):
                with self.subTest(root=root), patch.object(os, 'lstat', wraps=os.lstat) as reads, \
                        patch.object(shutil, 'disk_usage') as usage, patch.object(os, 'scandir') as listing:
                    with self.assertRaises(ValueError):
                        measure(str(root), 50)
                    usage.assert_not_called()
                    listing.assert_not_called()
                    self.assertEqual([Path(c.args[0]).name for c in reads.call_args_list][-2:],
                                     [parent.name, 'link'])
                    self.assertNotIn('child', [Path(c.args[0]).name for c in reads.call_args_list])

    def test_partial_scope(self):
        measure = runpy.run_path(str(SCRIPT))['measure']
        with tempfile.TemporaryDirectory() as base:
            root = Path(base).resolve()
            for i in range(12):
                group = root / str(i)
                group.mkdir()
                (group / 'private').write_bytes(b'x')
                (group / 'nested').mkdir()
            unknown = scan(root, '--limit', '1')
            self.assertTrue(unknown['root_incomplete'])
            partial = scan(root, '--limit', '13')
            self.assertTrue(partial['truncated'])
            self.assertFalse(partial['root_incomplete'])
            names = partial['unfinished_dirs']
            self.assertEqual(len(set(names)), 8)
            self.assertEqual(partial['more_unfinished_dirs'], 4)
            self.assertTrue(all(name.isdigit() for name in names))
            real = os.scandir

            def deny(path):
                if Path(path).name == '7':
                    raise PermissionError
                return real(path)

            with patch.object(os, 'scandir', deny):
                denied = measure(str(root), 50)
            self.assertEqual(denied['unfinished_dirs'], ['7'])
            self.assertEqual(denied['errors'], 1)
            self.assertEqual(denied['logical_bytes'], 11)
            self.assertNotIn('private', str(denied))
            complete = scan(root)
            self.assertEqual(complete['logical_bytes'], 12)
            self.assertNotIn('unfinished_dirs', complete)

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
