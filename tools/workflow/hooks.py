"""Inspect or use maintenance hooks for one Git command, without writing config."""
import os
from pathlib import Path
import subprocess
import sys

from check_source import git


def inspect_hooks():
    root = Path(__file__).resolve().parents[2]
    if root != Path.cwd() or root != Path(git('rev-parse', '--show-toplevel').decode().strip()).resolve():
        raise SystemExit('Run from the ForgeFlow source repository root.')
    configured = subprocess.run(['git', 'config', '--get', 'core.hooksPath'], capture_output=True)
    if configured.returncode not in (0, 1):
        raise SystemExit(configured.stderr.decode(errors='replace'))
    current = Path(git('rev-parse', '--git-path', 'hooks').decode().strip())
    target = root / '.githooks'
    print('Git hooks:', current, '(configured)' if not configured.returncode else '(default)')
    print('Worktrees:', git('worktree', 'list', '--porcelain').count(b'worktree '),
          '- local config may be shared. No config changes.')
    if current.resolve() != target:
        active = [p.name for p in current.glob('*') if p.is_file() and not p.name.endswith('.sample')]
        if not configured.returncode or active:
            raise SystemExit(f'Conflict: preserve existing hooks at {current} {active}. Run checks manually.')
    for name in ('pre-commit', 'pre-push'):
        hook = target / name
        if not hook.is_file() or not os.access(hook, os.X_OK):
            raise SystemExit(f'Missing or non-executable: {hook}')
    print('ForgeFlow hooks:', 'active' if current.resolve() == target else 'available for one command')


def main(args):
    if not args or args[0] not in ('check', 'commit', 'push'):
        raise SystemExit('Usage: hooks.py check | commit <git args> | push <git args>')
    inspect_hooks()
    print('Python:', sys.version.split()[0], 'Git:', git('--version').decode().strip())
    if sys.version_info < (3, 11):
        raise SystemExit('Python 3.11 or newer required')
    if args[0] != 'commit':
        import yaml
        print('PyYAML:', yaml.__version__, flush=True)
        subprocess.run(['node', 'tools/workflow/repo_workspace.mjs', '--check-root'], check=True)
    if args[0] == 'check':
        return 0
    sys.stdout.flush()
    return subprocess.run(['git', '-c', 'core.hooksPath=.githooks', *args]).returncode


if __name__ == '__main__':
    try:
        raise SystemExit(main(sys.argv[1:]))
    except (OSError, ImportError, subprocess.CalledProcessError) as error:
        raise SystemExit(str(error))
