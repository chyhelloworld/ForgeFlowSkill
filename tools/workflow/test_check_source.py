"""Test the same Git-index entry used by the hook and Windows CI."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from check_source import PROTECTED, REPORTING_HEADING, REPORTING_SOURCE
from repo_checks import selected_groups


CHECK = Path(__file__).resolve().with_name('check_source.py')
COPY = PROTECTED[REPORTING_SOURCE][0]
ENTRY = 'skills/ff-intake/SKILL.md'
TARGET = 'skills/ff-intake/references/local.md'


class SourceChecks(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix='ff-index-check-'))
        self.addCleanup(lambda: print(f'Git index fixture: {self.root}'))
        self.git('init', '-q')
        self.rule = REPORTING_HEADING + 'Shared reporting rule.\n\n'
        for source, copies in PROTECTED.items():
            text = self.rule if source == REPORTING_SOURCE else 'Shared source.\n'
            for name in (source, *copies):
                self.write(name, text)
        self.write(ENTRY, self.rule + '[Read the reference](references/local.md)\n')
        self.write(TARGET, 'Local reference.\n')
        self.git('add', '--', 'docs', 'skills')
        self.commit('fixture baseline')

    def write(self, name, text):
        target = self.root / name
        target.parent.mkdir(exist_ok=True, parents=True)
        target.write_bytes(text.encode('utf-8'))

    def git(self, *args):
        return subprocess.run(['git', *args], cwd=self.root, capture_output=True, check=True)

    def commit(self, message):
        self.git('-c', 'core.hooksPath=.githooks', '-c', 'user.name=Fixture',
                 '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', message)

    def check(self, *args, expected=0):
        run = subprocess.run([sys.executable, '-B', '-X', 'utf8', str(CHECK), *args],
                             cwd=self.root, capture_output=True, text=True, encoding='utf-8')
        self.assertEqual(run.returncode, expected, run.stdout + run.stderr)
        return run.stdout

    def test_staged_normal_edit_ignores_unstaged_copy_and_needs_no_package(self):
        self.write(ENTRY, self.rule + '[Read the reference](references/local.md)\n\nAn ordinary edit.\n')
        self.git('add', '--', ENTRY)
        self.write(COPY, 'Unstaged interference.\n')
        self.check()
        self.assertFalse((self.root / 'MANIFEST.json').exists())

    def test_bad_staged_copy_is_reported_in_all_mode_and_repair_passes(self):
        self.write(COPY, 'Damage staged into the index.\n')
        self.git('add', '--', COPY)
        self.write(COPY, self.rule)
        for args in ((), ('--all',)):
            output = self.check(*args, expected=1)
            self.assertIn(f'{COPY}: protected copy differs', output)
            print(output, end='')
        self.git('add', '--', COPY)
        self.check('--all')

    def test_removed_target_is_checked_even_when_the_link_was_not_edited(self):
        self.git('rm', '--cached', '--', TARGET)
        self.assertIn(f'{ENTRY}: broken local link', self.check(expected=1))

    def test_directory_link_checks_final_index_after_children_are_removed(self):
        self.write('README.md', '[可编辑图源](docs/diagrams/)\n')
        for name in ('one.drawio', 'two.drawio'):
            self.write(f'docs/diagrams/{name}', 'diagram\n')
        self.git('add', '--', 'README.md', 'docs/diagrams')
        self.commit('directory link baseline')
        self.git('rm', '--cached', '--', 'docs/diagrams/one.drawio')
        self.check()
        self.git('rm', '--cached', '--', 'docs/diagrams/two.drawio')
        self.assertIn('README.md: broken local link docs/diagrams/ (docs/diagrams)', self.check(expected=1))

    def test_base_comparison_reports_broken_changed_maintainer_link(self):
        self.write('docs/maintainers/example.md', '[No such file](missing.md)\n')
        self.git('add', '--', 'docs/maintainers/example.md')
        self.commit('changed documentation')
        self.assertIn('docs/maintainers/example.md: broken local link',
                      self.check('--all', '--base', 'HEAD^', expected=1))

    def test_review_runner_and_review_skill_have_distinct_test_selection(self):
        self.assertEqual(selected_groups(['tools/review/ff-reviewer.mjs']), {'review'})
        self.assertEqual(selected_groups(['skills/ff-review/SKILL.md']), {'source', 'skills'})

    def test_example_policy_selects_its_contract(self):
        self.assertEqual(selected_groups(['templates/ff-policy.example.json']), {'docs', 'policy-template'})

    def test_pre_push_rejects_missing_fixture_root_before_creating_a_workspace(self):
        self.write('tools/openspec/example.md', 'Test a real OpenSpec path change.\n')
        self.git('add', '--', 'tools/openspec/example.md')
        self.commit('select OpenSpec checks')
        tip = self.git('rev-parse', 'HEAD').stdout.decode('ascii').strip()
        base = self.git('rev-parse', 'HEAD^').stdout.decode('ascii').strip()
        refs = f'{tip} {tip} refs/heads/example {base}\n'

        with tempfile.TemporaryDirectory(prefix='ff-pre-push-temp-') as system_temp:
            env = {**os.environ, **dict.fromkeys(('TMP', 'TEMP', 'TMPDIR'), system_temp)}
            env.pop('FF_TEST_ROOT', None)
            result = subprocess.run(
                [sys.executable, '-B', '-X', 'utf8', str(CHECK.with_name('repo_checks.py')), 'pre-push', 'origin'],
                cwd=self.root, env=env, input=refs, capture_output=True, encoding='utf-8',
            )
            self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
            self.assertIn('selected checks: openspec', result.stdout)
            self.assertIn('FF_TEST_ROOT', result.stderr)
            self.assertEqual(list(Path(system_temp).iterdir()), [], result.stderr)
            self.assertNotIn('Traceback', result.stderr)


if __name__ == '__main__':
    unittest.main()
