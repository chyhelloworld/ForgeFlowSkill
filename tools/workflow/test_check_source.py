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

    def test_title(self):
        self.write(ENTRY, self.rule + '[Read](references/local.md "Local file")\n')
        self.git('add', '--', ENTRY)
        self.check()

    def test_reference_target(self):
        self.write(ENTRY, self.rule + '[Read][ref]\n\n[ref]: references/missing.md "File"\n')
        self.git('add', '--', ENTRY)
        self.assertIn('broken local link references/missing.md', self.check(expected=1))

    def test_code_examples_and_external_links(self):
        self.write(ENTRY, self.rule + """
Use `[sample](fake.md)` or [web](https://example.org/path "Title").
[web]: //example.org
~~~md
[ref]: missing.md
~~~
```
[sample](missing.md)
```
""")
        self.git('add', '--', ENTRY)
        self.check()

    def test_reference_deletion_in_ci_and_skill_boundary(self):
        self.write(ENTRY, self.rule + '[Read][ref]\n\n[ref]: <references/local.md> "File"\n')
        self.git('add', '--', ENTRY)
        self.check()
        self.commit('reference baseline')
        self.git('rm', '--cached', '--', TARGET)
        self.commit('remove only target')
        self.assertIn('broken local link references/local.md', self.check('--base', 'HEAD^', expected=1))
        self.write(ENTRY, self.rule + '[out][ref]\n\n[ref]: ../../' + REPORTING_SOURCE)
        self.git('add', '--', ENTRY)
        self.assertIn('link leaves its installed skill', self.check(expected=1))

    def test_pre_push_rejects_committed_damage_even_when_index_repaired(self):
        self.write(COPY, 'Bad copy.\n')
        self.git('add', '--', COPY)
        self.commit('damaged copy')
        self.write(COPY, self.rule)
        self.git('add', '--', COPY)
        tip = self.git('rev-parse', 'HEAD').stdout.decode().strip()
        base = self.git('rev-parse', 'HEAD^').stdout.decode().strip()
        result = subprocess.run(
            [sys.executable, '-B', '-X', 'utf8', str(CHECK.with_name('repo_checks.py')), 'pre-push', 'origin'],
            cwd=self.root, input=f'{tip} {tip} refs/heads/example {base}\n', capture_output=True, encoding='utf-8')
        self.assertEqual(result.returncode, 1)
        self.assertIn(f'{COPY}: protected copy differs', result.stderr)
        self.assertNotIn('Check fixtures:', result.stderr)

    def transport(self):
        source = CHECK.parents[2]
        for name in ('.githooks/pre-commit', '.githooks/pre-push', 'tools/workflow/check_source.py',
                     'tools/workflow/hooks.py', 'tools/workflow/repo_checks.py', 'tools/workflow/repo_workspace.mjs',
                     'tools/installer/testing/workspace.mjs', 'tools/installer/files.mjs'):
            self.write(name, (source / name).read_text(encoding='utf-8'))
            if name.startswith('.githooks/'):
                (self.root / name).chmod(0o755)
        self.git('config', 'user.name', 'Fixture')
        self.git('config', 'user.email', 'fixture@example.invalid')
        self.git('config', 'commit.gpgSign', 'false')
        # Exercise real Git transport and selection without nesting an installer/guide suite.
        self.write('docs/check_guide.py', 'print("fixture guide executed")\n')
        self.git('add', '--', '.githooks', 'tools', 'docs')
        self.commit('install test hooks')
        self.git('clone', '--bare', '-q', '.', 'remote.git')
        self.git('remote', 'add', 'test', './remote.git')
        env = {**os.environ, 'GIT_CONFIG_GLOBAL': os.devnull, 'GIT_CONFIG_NOSYSTEM': '1'}
        env.pop('FF_TEST_ROOT', None)

        def command(*args, expected=0):
            result = subprocess.run(
                args, cwd=self.root,
                capture_output=True, encoding='utf-8', errors='replace', env=env)
            output = result.stdout + result.stderr
            print(output)
            self.assertEqual(result.returncode, expected, output)
            return output

        def hooks(*args, expected=0):
            return command(sys.executable, '-B', '-X', 'utf8', 'tools/workflow/hooks.py', *args, expected=expected)

        return hooks, command, env

    def test_plain_git_uses_opt_in_hooks_until_disabled(self):
        hooks, command, _ = self.transport()
        hooks('enable')
        hooks('enable')
        self.assertIn('hooks: active', hooks('check'))
        self.write(COPY, 'Damaged.\n')
        self.git('add', '--', COPY)
        self.assertIn('protected copy differs', command('git', 'commit', '-m', 'reject', expected=1))
        command('git', 'commit', '--no-verify', '-qm', 'bypass')
        self.assertIn('protected copy differs', command('git', 'push', 'test', 'HEAD', expected=1))
        self.write(COPY, self.rule)
        self.write('README.md', '[ok](' + TARGET + ' "Title")\n')
        self.git('add', '--', COPY, 'README.md')
        self.assertIn('0 issue(s)', command('git', 'commit', '-m', 'repair'))
        self.assertIn('fixture guide executed', command('git', 'push', 'test', 'HEAD'))
        self.assertEqual(self.git('rev-parse', 'HEAD').stdout,
                         self.git('--git-dir=remote.git', 'rev-parse', 'HEAD').stdout)
        self.write('tools/openspec/example.md', 'Select OpenSpec checks.\n')
        self.git('add', '--', 'tools/openspec')
        command('git', 'commit', '-m', 'requires configured root')
        blocked = command('git', 'push', 'test', 'HEAD', expected=1)
        self.assertIn('BLOCKED: Set FF_TEST_ROOT', blocked)
        self.assertNotIn('Check fixtures:', blocked)
        hooks('disable')
        self.assertNotIn(b'core.hookspath', self.git('config', '--local', '--list').stdout.lower())
        self.assertNotIn('Staged source checks', command('git', 'commit', '--allow-empty', '-m', 'restored'))
        self.assertNotIn('selected checks', command('git', 'push', 'test', 'HEAD'))

    def test_one_command_hooks_with_local_remote(self):
        hooks, _, env = self.transport()
        env['FF_TEST_ROOT'] = str(self.root)
        self.assertIn('outside the source checkout', hooks('check', expected=1))
        del env['FF_TEST_ROOT']
        self.assertIn('unset', hooks('check'))
        self.write('.git/hooks/pre-commit', '#!/bin/sh\nexit 1\n')
        self.assertIn('Conflict', hooks('check', expected=1))
        (self.root / '.git/hooks/pre-commit').unlink()
        self.write(COPY, 'Damaged.\n')
        self.git('add', '--', COPY)
        self.assertIn('protected copy differs', hooks('commit', '-m', 'reject', expected=1))
        self.git('-c', 'core.hooksPath=empty', 'commit', '-qm', 'bypass')
        self.assertIn('protected copy differs', hooks('push', 'test', 'HEAD', expected=1))
        self.write(COPY, self.rule)
        self.write('README.md', '[ok](' + TARGET + ' "Title")\n')
        self.git('add', '--', COPY, 'README.md')
        hooks('commit', '-m', 'repair')
        self.assertIn('fixture guide executed', hooks('push', 'test', 'HEAD'))
        self.assertEqual(self.git('rev-parse', 'HEAD').stdout,
                         self.git('--git-dir=remote.git', 'rev-parse', 'HEAD').stdout)
        self.assertNotIn(b'core.hookspath', self.git('config', '--local', '--list').stdout.lower())
        self.git('config', 'core.hooksPath', 'custom')
        self.assertIn('Conflict', hooks('check', expected=1))
        self.assertEqual(self.git('config', '--local', 'core.hooksPath').stdout.strip(), b'custom')

    def test_unselected_push_checks_committed_deletion_without_workspace(self):
        target = 'planning/roadmap.md'
        other = 'planning/unused.md'
        self.write('README.md', f'[Roadmap]({target})\n')
        self.write(target, 'Roadmap\n')
        self.write(other, 'Unused\n')
        self.git('add', '--', 'README.md', 'planning')
        self.commit('planning baseline')
        hooks, _, env = self.transport()
        scratch = self.root.parent / (self.root.name + '-checks')
        scratch.mkdir()
        env['FF_TEST_ROOT'] = str(scratch)
        remote = self.git('rev-parse', 'HEAD').stdout
        self.git('rm', '--', target)
        self.git('-c', 'core.hooksPath=empty', 'commit', '-qm', 'delete only target')
        self.write(target, 'Repaired\n')
        self.git('add', '--', target)
        self.check()
        blocked = hooks('push', 'test', 'HEAD', expected=1)
        self.assertIn('selected checks: none', blocked)
        self.assertIn(f'README.md: broken local link {target}', blocked)
        self.assertEqual(self.git('--git-dir=remote.git', 'rev-parse', 'HEAD').stdout, remote)
        self.assertEqual(list(scratch.iterdir()), [])
        self.commit('repair link target')
        self.assertIn('selected checks: none', hooks('push', 'test', 'HEAD'))
        self.git('rm', '--', other)
        self.commit('remove unused document')
        self.assertIn('selected checks: none', hooks('push', 'test', 'HEAD'))
        self.assertEqual(self.git('--git-dir=remote.git', 'rev-parse', 'HEAD').stdout,
                         self.git('rev-parse', 'HEAD').stdout)
        self.assertEqual(list(scratch.iterdir()), [])

    def test_empty_push_skips_workspace(self):
        with tempfile.TemporaryDirectory() as scratch:
            env = {**os.environ, 'FF_TEST_ROOT': scratch}
            run = subprocess.run([sys.executable, '-B', str(CHECK.with_name('repo_checks.py')), 'pre-push', 'origin'],
                                 env=env, cwd=self.root, input=b'', capture_output=True)
            self.assertEqual(run.returncode, 0, run.stderr)
            self.assertEqual(list(Path(scratch).iterdir()), [])

    def test_simple_inline_link_uses_staged_target(self):
        self.write(ENTRY, self.rule + '[Read](references/missing.md)\n')
        self.git('add', '--', ENTRY)
        self.write(ENTRY, self.rule + '[Read](references/local.md)\n')
        self.assertIn('broken local link references/missing.md', self.check(expected=1))
        self.git('add', '--', ENTRY)
        self.check()

    def test_parenthesized_destination_and_empty_image_label(self):
        self.write('README.md', '[Guide](docs/a(b).md "Read")\n![](docs/plot.svg)\n')
        self.write('docs/a(b).md', 'Guide\n')
        self.git('add', '--', 'README.md', 'docs')
        self.assertIn('broken local link docs/plot.svg', self.check(expected=1))
        self.write('docs/plot.svg', '<svg/>')
        self.git('add', '--', 'docs')
        self.check()
        self.git('rm', '--cached', '--', 'docs/a(b).md')
        self.assertIn('broken local link docs/a(b).md', self.check(expected=1))

    def test_title_parentheses_and_inline_code_label(self):
        self.write(ENTRY, self.rule + '[Read](references/local.md "See (notes)")\n')
        self.git('add', '--', ENTRY)
        self.check()
        self.write(ENTRY, self.rule + '[`Read`](missing.md)\n')
        self.git('add', '--', ENTRY)
        self.assertIn('broken local link missing.md', self.check(expected=1))

    def test_persistent_hooks_preserve_existing_settings_and_other_worktrees(self):
        hooks, command, _ = self.transport()
        self.write('.git/hooks/pre-push', '#!/bin/sh\nexit 1\n')
        self.assertIn('Conflict', hooks('enable', expected=1))
        (self.root / '.git/hooks/pre-push').unlink()
        self.git('config', 'core.hooksPath', 'custom')
        self.assertIn('Conflict', hooks('enable', expected=1))
        self.assertIn('Preserving', hooks('disable', expected=1))
        self.assertEqual(self.git('config', '--local', 'core.hooksPath').stdout.strip(), b'custom')
        self.git('config', 'core.hooksPath', '.githooks')
        self.assertIn('hooks: active', hooks('enable'))
        self.assertIn('Preserving', hooks('disable', expected=1))
        self.assertEqual(self.git('config', '--local', 'core.hooksPath').stdout.strip(), b'.githooks')
        self.git('config', '--unset', 'core.hooksPath')
        command('git', 'worktree', 'add', '--detach', 'second', 'HEAD')
        for action in ('enable', 'disable'):
            self.assertIn('Refusing to change shared', hooks(action, expected=1))
        self.assertIn('0 issue(s)', hooks('commit', '--allow-empty', '-m', 'single command'))
        self.assertNotIn(b'core.hookspath', self.git('config', '--local', '--list').stdout.lower())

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
