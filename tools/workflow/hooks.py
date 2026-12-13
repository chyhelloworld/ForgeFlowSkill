"""Inspect, opt into or run ForgeFlow source maintenance hooks."""
import os
from pathlib import Path
import subprocess
import sys

from check_source import git


# Distinguish our local setting from the historical manual ".githooks" value.
LOCAL_PATH = './.githooks'


def prepare_hooks(action):
    root = Path(__file__).resolve().parents[2]
    if root != Path.cwd() or root != Path(git('rev-parse', '--show-toplevel').decode().strip()).resolve():
        raise SystemExit('Run from the ForgeFlow source repository root.')
    configured = subprocess.run(['git', 'config', '--get-all', 'core.hooksPath'], capture_output=True)
    if configured.returncode not in (0, 1):
        raise SystemExit(configured.stderr.decode(errors='replace'))
    current = Path(git('rev-parse', '--git-path', 'hooks').decode().strip())
    target = root / '.githooks'
    trees = git('worktree', 'list', '--porcelain', '-z').split(b'\0')
    count = sum(row.startswith(b'worktree ') for row in trees)
    print('Git hooks:', current, '(configured)' if not configured.returncode else '(default)')
    if configured.stdout:
        print('core.hooksPath:', configured.stdout.decode(errors='replace').rstrip())
    print('Worktrees:', count, '- local config is shared.')
    if count != 1:
        print('Use hooks.py commit or push for one command. Persistent changes require a single worktree.')
        if action in ('enable', 'disable'):
            raise SystemExit('Refusing to change shared configuration.')
    if action == 'disable':
        if configured.returncode:
            print('No hooksPath configured.')
            return
        if configured.stdout.splitlines() != [LOCAL_PATH.encode()]:
            raise SystemExit('Preserving existing hooksPath. Expected only the local ./.githooks setting.')
        git('config', '--local', '--fixed-value', '--unset', 'core.hooksPath', LOCAL_PATH)
        print('Restored default hooks directory.')
        return
    enabled = current.resolve() == target
    if not enabled:
        active = [p.name for p in current.glob('*') if p.is_file() and not p.name.endswith('.sample')]
        if not configured.returncode or active:
            raise SystemExit(f'Conflict: preserve existing hooks at {current} {active}. Run checks manually.')
    if action == 'enable':
        git('ls-files', '--error-unmatch', '--', '.githooks/pre-commit', '.githooks/pre-push',
            'tools/workflow/hooks.py')
    for name in ('pre-commit', 'pre-push'):
        hook = target / name
        if not hook.is_file() or not os.access(hook, os.X_OK):
            raise SystemExit(f'Missing or non-executable: {hook}')
    print('ForgeFlow hooks:', 'active' if enabled else 'available for one command')
    return enabled


def main(args):
    action = args[0] if args else None
    if action not in ('commit', 'push') and not (len(args) == 1 and action in ('check', 'enable', 'disable')):
        raise SystemExit('Usage: hooks.py check | enable | disable | commit <git args> | push <git args>')
    enabled = prepare_hooks(action)
    if action == 'disable':
        return 0
    print('Python:', sys.version.split()[0], 'Git:', git('--version').decode().strip())
    if sys.version_info < (3, 11):
        raise SystemExit('Python 3.11 or newer required')
    if action != 'commit':
        import yaml
        print('PyYAML:', yaml.__version__, flush=True)
        subprocess.run(['node', 'tools/workflow/repo_workspace.mjs', '--check-root'], check=True)
    if action == 'enable' and not enabled:
        git('config', '--local', 'core.hooksPath', LOCAL_PATH)
        print('Enabled for ordinary Git commands. Restore with hooks.py disable before adding worktrees.')
    if action in ('check', 'enable'):
        return 0
    sys.stdout.flush()
    return subprocess.run(['git', '-c', 'core.hooksPath=.githooks', *args]).returncode


if __name__ == '__main__':
    try:
        raise SystemExit(main(sys.argv[1:]))
    except (OSError, ImportError, subprocess.CalledProcessError) as error:
        raise SystemExit(str(error))
