"""Run ForgeFlow repository checks on the commit being pushed or a clean CI checkout."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import time

from check_source import active_doc, git, git_paths, index_files, snapshot_errors


PYTHON = (sys.executable, '-B', '-X', 'utf8')
INSTALLER_TESTS = Path('tools/installer/tests')
FROZEN_TESTS = {'payload.test.mjs', 'npx-cleanup.test.mjs'}
SKILL_TESTS = ('docs-drift', 'lean-workflow-guardrails', 'four-layer-loading',
               'defense-guidance', 'project-consistency', 'docker-resources')
OPEN_SPEC_TESTS = ('ff-adopt', 'ff-build', 'ff-goal-status', 'ff-status')
CI_GROUPS = {'source', 'review', 'rsi', 'workflow', 'docs', 'installer',
             'openspec', 'codegraph', 'dsh', 'payload'}


def selected_groups(paths):
    groups = set()
    for name in paths:
        if name.startswith(('skills/', 'docs/maintainers/')) or name in {
                'skill-versions.json', 'package.json', 'evaluations/scenarios.json'}:
            groups.update(('source', 'skills'))
        if name.startswith('tools/review/'):
            groups.add('review')
        if name.startswith('tools/rsi/'):
            groups.add('rsi')
        if name.startswith(('tools/workflow/', '.githooks/', '.github/')) or name in {
                'tools/validate_package.py', 'tools/test_spec_lifecycle.py', 'tools/spec_lifecycle.py', 'ROUTING.md'}:
            groups.update(('source', 'workflow'))
        if name.startswith(('docs/', 'templates/')) or active_doc(name):
            groups.add('docs')
        if name == 'templates/ff-policy.example.json':
            groups.add('policy-template')
        if name.startswith(('tools/installer/', 'bin/')) or name in {'installer.mjs', 'package.json'}:
            groups.update(('installer', 'payload'))
        if name.startswith('tools/openspec/'):
            groups.add('openspec')
        if name.startswith('tools/codegraph/'):
            groups.add('codegraph')
        if name.startswith('dsh-plugin/'):
            groups.add('dsh')
    return groups


def find_push_tips(refs, remote):
    tips = {}
    for row in refs:
        _, local_oid, remote_ref, remote_oid = row.split()
        if not remote_ref.startswith('refs/heads/') or not local_oid.strip('0'):
            continue
        if remote_oid.strip('0'):
            known = subprocess.run(['git', 'cat-file', '-e', f'{remote_oid}^{{commit}}'],
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
            diff = (git('diff', '--name-only', '-z', '--no-renames', remote_oid, local_oid, '--')
                    if known else git('ls-tree', '--name-only', '-r', '-z', local_oid))
        else:
            diff = git('log', '--format=', '--name-only', '-z', '--no-renames',
                       '--diff-merges=first-parent', local_oid, '--not', f'--remotes={remote}')
        tips.setdefault(local_oid, set()).update(name.lstrip('\n') for name in git_paths(diff) if name.lstrip('\n'))
    return tips


def require_fixture_root():
    if not os.environ.get('FF_TEST_ROOT'):
        raise SystemExit('BLOCKED: Set FF_TEST_ROOT to an existing absolute, non-symlink directory outside the source checkout and retry.')


def pre_push_plan(refs, remote):
    plan = {}
    tips = find_push_tips(refs, remote)
    for oid, paths in tips.items():
        groups = sorted(selected_groups(paths))
        print(f'{oid}: selected checks: {", ".join(groups) or "none"}', flush=True)
        if groups:
            plan[oid] = groups
    if any('installer' in groups or 'openspec' in groups for groups in plan.values()):
        require_fixture_root()
    # Even an unselected deletion can break links from unchanged documents.
    for oid, paths in tips.items():
        if not paths:
            continue
        problems = snapshot_errors(index_files(oid), paths)
        if problems:
            raise SystemExit(f'{oid}:\n' + '\n'.join(problems))
    return plan


def checkout_fixture(commit, directory):
    source = directory / 'source'
    source.mkdir()
    with subprocess.Popen(['git', 'archive', '--format=tar', commit], stdout=subprocess.PIPE) as archive:
        with tarfile.open(fileobj=archive.stdout, mode='r|') as data:
            data.extractall(source, filter='data')
        archive.stdout.read()
        if archive.wait():
            raise ValueError(f'Cannot export {commit}')
    return source


class Run:
    def __init__(self, directory, root, logs, prefix=''):
        self.root = root
        self.logs = logs
        self.prefix = prefix
        self.failed = False
        self.env = os.environ.copy()
        for name in git('rev-parse', '--local-env-vars').decode('ascii').splitlines():
            self.env.pop(name, None)
        self.scratch = directory / 'temp'
        self.scratch.mkdir()
        self.env.update({name: str(self.scratch) for name in ('TMP', 'TEMP', 'TMPDIR')})
        self.env['FF_TEST_ROOT'] = str(directory)
        self.env.update(PYTHONIOENCODING='utf-8', PYTHONDONTWRITEBYTECODE='1')

    def step(self, label, *command, git_env=False):
        print(f'\n[{label}] {subprocess.list2cmdline(command)}', flush=True)
        start = time.monotonic()
        result = subprocess.run(command, cwd=self.root,
                                env=None if git_env else self.env, stdout=subprocess.PIPE,
                                stderr=subprocess.STDOUT)
        (self.logs / f'{self.prefix}{label}.log').write_bytes(result.stdout)
        timing = f'[{label}] exit={result.returncode} seconds={time.monotonic() - start:.3f}'
        with (self.logs / f'{self.prefix}timing.log').open('a', encoding='utf-8') as record:
            record.write(timing + '\n')
        print(result.stdout.decode('utf-8', errors='replace'), end='', flush=True)
        print(timing, flush=True)
        self.failed |= result.returncode != 0
        return result.returncode == 0

    def installer(self, label, files):
        self.step(label, 'node', 'tools/installer/test-workspace.mjs', '--', *(str(file) for file in files))

    def groups(self, groups, *, ci=False):
        if 'source' in groups:
            self.step('source', *PYTHON, 'tools/validate_package.py', '.', '--source')
        if 'review' in groups:
            self.step('review', 'node', '--test', 'tools/review/ff-reviewer.test.mjs')
        if 'rsi' in groups:
            self.step('rsi', 'node', '--test', 'tools/rsi/ff-rsi.test.mjs')
        if 'workflow' in groups:
            self.step('workflow', *PYTHON, '-m', 'unittest', 'discover', '-s', 'tools/workflow', '-p', 'test_*.py', '-v')
            self.step('legacy-policy', *PYTHON, 'tools/test_spec_lifecycle.py')
            self.step('intake', 'node', '--test', 'tools/workflow/test_lightweight_intake.mjs')
        elif 'skills' in groups:
            self.step('skill-content', *PYTHON, 'tools/workflow/test_intent_contract.py')
        if 'docs' in groups:
            self.step('guide', *PYTHON, 'docs/check_guide.py', '--check')
        if 'openspec' in groups:
            self.step('openspec', 'node', '--test', *(f'tools/openspec/{name}.test.mjs' for name in OPEN_SPEC_TESTS))
        if 'codegraph' in groups:
            self.step('codegraph', *PYTHON, '-m', 'unittest', 'discover', '-s', 'tools/codegraph', '-p', 'test_*.py', '-v')
        if 'dsh' in groups:
            files = sorted(self.root.glob('dsh-plugin/tests/*.test.mjs'))
            # The DSH fixture discovers projects through ancestors. Keep an
            # installed ForgeFlow in the maintainer's parent folder out of it.
            if files and self.step('dsh-fixture', 'git', 'init', '-q', str(self.scratch)):
                self.step('dsh', 'node', '--test', *(str(file) for file in files))
        if 'payload' in groups:
            self.step('payload-decoder', 'node', '--test', '--test-name-pattern=strict decoder',
                      str(INSTALLER_TESTS / 'payload.test.mjs'))
        if 'installer' in groups:
            if self.step('fixture-manifest', 'node', 'tools/installer/update-manifest.mjs'):
                if ci:
                    files = sorted(INSTALLER_TESTS / file.name for file in (self.root / INSTALLER_TESTS).glob('*.test.mjs')
                                   if file.name not in FROZEN_TESTS)
                    self.installer('installer', files)
                else:
                    self.installer('installer-resources', [INSTALLER_TESTS / 'resource-workspace.test.mjs'])
                    self.step('installer-smoke', 'node', '--test', '--test-name-pattern=^cold install:',
                              str(INSTALLER_TESTS / 'install.test.mjs'))
        if not ci:
            # Full CI includes these tests in the installer suite. Local
            # installer smoke coverage does not include the skill contracts.
            distribution = set(SKILL_TESTS) if 'skills' in groups else set()
            if 'policy-template' in groups:
                distribution.add('docs-drift')
            if distribution:
                self.step('distribution', 'node', '--test',
                          *(str(INSTALLER_TESTS / f'{name}.test.mjs') for name in sorted(distribution)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workspace', type=Path, help=argparse.SUPPRESS)
    commands = parser.add_subparsers(dest='mode', required=True)
    commands.add_parser('pre-push').add_argument('remote')
    commands.add_parser('ci').add_argument('--base')
    commands.add_parser('release')
    args = parser.parse_args()
    if args.workspace is None:
        if args.mode == 'pre-push':
            # Forward the checks selected from Git's refs through the workspace wrapper.
            plan = pre_push_plan(sys.stdin, args.remote)
            if not plan:
                return 0
            selected = json.dumps(plan).encode('utf-8')
        else:
            require_fixture_root()
            selected = None
        wrapper = Path(__file__).with_name('repo_workspace.mjs')
        return subprocess.run(['node', str(wrapper), sys.executable, *sys.argv[1:]], input=selected).returncode
    workspace = args.workspace
    logs = workspace.parent
    if not logs.name.startswith('ff-repo-checks-') or not (workspace / '.ff-test-owner.json').is_file():
        parser.error('Expected the owned workspace created by the repository test runner.')
    if args.mode == 'pre-push':
        failed = False
        # Keep nested Windows exports short. Full commit IDs remain in the plan output.
        for number, (oid, groups) in enumerate(json.load(sys.stdin).items()):
            directory = workspace / str(number)
            print(f'{oid}: workspace {directory}', flush=True)
            directory.mkdir()
            run = Run(directory, checkout_fixture(oid, directory), logs, f'{oid[:12]}-')
            run.groups(groups)
            failed |= run.failed
        return failed

    root = Path.cwd()
    run = Run(workspace, root, logs)
    if args.mode == 'release':
        run.step('frozen-manifest', *PYTHON, 'tools/validate_package.py', '.')
        run.installer('frozen-payload', [INSTALLER_TESTS / name for name in sorted(FROZEN_TESTS)])
    else:
        base = ['--base', args.base] if args.base else []
        run.step('index', *PYTHON, 'tools/workflow/check_source.py', '--all', *base, git_env=True)
        # Source installer tests need a matching test manifest. Build it in the
        # exported fixture only; the checked-in outputs are reserved for release.
        run.root = checkout_fixture('HEAD', workspace)
        run.groups(CI_GROUPS, ci=True)
    return run.failed


if __name__ == '__main__':
    raise SystemExit(main())
