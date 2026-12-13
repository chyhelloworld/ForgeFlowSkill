"""Check staged skill copies and local links without consulting release artifacts."""
import argparse
import io
from itertools import chain
from pathlib import PurePosixPath
import posixpath
import re
import subprocess
from urllib.parse import unquote


WORKFLOW = 'intake grill spec design prove plan implement review deliver diagnose tdd handoff'
REPORTING_SOURCE = 'docs/maintainers/INTENT-LOOP.md'
REPORTING_HEADING = '## 具体汇报\n\n'
LINKS = re.compile(
    r'\[[^\]\n]*\]\([ \t]*(<[^>\n]+>|(?:[^()\n]|\([^()\n]*\))+?)'
    r'''(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?[ \t]*\)''')
DEFINITIONS = re.compile(r'^ {0,3}\[[^\]\n]+\]:[ \t]*(<[^>\n]+>|\S+)', re.MULTILINE)


def skill_references(filename, roles):
    return [f'skills/ff-{role}/references/{filename}' for role in roles.split()]


PROTECTED = {
    REPORTING_SOURCE: skill_references('intent-loop.md', 'intake grill spec design prove plan implement review deliver handoff'),
    'docs/maintainers/USE-FEEDBACK.md': skill_references(
        'use-feedback.md', 'deliver handoff retro diagnose tdd research writing-fragments writing-shape writing-beats'),
    'docs/maintainers/SPEC-LIFECYCLE.md': skill_references('spec-lifecycle.md', WORKFLOW),
    'docs/maintainers/CODEX-GOAL-BRIDGE.md': skill_references('goal-bridge.md', 'intake plan implement handoff deliver'),
    'docs/maintainers/DOCKER-RESOURCES.md': skill_references('docker-resources.md', 'implement tdd'),
    'skills/ff-review/references/review-handoff.md': skill_references('review-handoff.md', 'implement'),
    'docs/maintainers/PROJECT-CONSISTENCY.md': skill_references(
        'project-consistency.md', 'design implement review architecture-derive'),
}


def git(*arguments, data=None):
    return subprocess.run(['git', *arguments], input=data, stdout=subprocess.PIPE, check=True).stdout


def git_paths(data):
    return data.decode('utf-8').rstrip('\0').split('\0') if data else []


def index_files(commit=None):
    result = {}
    listing = git('ls-tree', '-rz', commit) if commit else git('ls-files', '--stage', '-z')
    for item in git_paths(listing):
        header, name = item.split('\t', 1)
        if commit:
            mode, _, oid = header.split()
        else:
            mode, oid, stage = header.split()
            if stage != '0':
                raise ValueError(f'{name}: unresolved index stages')
        if mode in {'100644', '100755'}:
            result[name] = oid
    return result


def index_bytes(index, names):
    oids = sorted({index[name] for name in names if name in index})
    if not oids:
        return {}
    response = io.BytesIO(git('cat-file', '--batch', data=('\n'.join(oids) + '\n').encode('ascii')))
    blobs = {}
    for oid in oids:
        returned, kind, size = response.readline().decode('ascii').split()
        if returned != oid or kind != 'blob':
            raise ValueError(f'Expected Git blob {oid}')
        blobs[oid] = response.read(int(size))
        response.read(1)
    return {name: blobs[index[name]] for name in names if name in index}


def reporting_rule(data):
    text = data.decode('utf-8').replace('\r\n', '\n')
    if text.count(REPORTING_HEADING) == 1:
        return text.split(REPORTING_HEADING, 1)[1].split('\n\n', 1)[0]


def protected_errors(contents, entries):
    for source, copies in PROTECTED.items():
        expected = contents.get(source)
        if expected is None:
            yield f'{source}: missing protected source'
        for copy in copies:
            if copy not in contents:
                yield f'{copy}: missing protected copy of {source}'
            elif expected is not None and contents[copy] != expected:
                yield f'{copy}: protected copy differs from {source}'
    if REPORTING_SOURCE not in contents:
        return
    expected = reporting_rule(contents[REPORTING_SOURCE])
    if not expected:
        yield f'{REPORTING_SOURCE}: missing or repeated concrete-reporting section'
        return
    for entry in entries:
        if reporting_rule(contents[entry]) != expected:
            yield f'{entry}: concrete-reporting section differs from {REPORTING_SOURCE}'


def prose(text):
    """Skip fenced examples and single-line code spans in repository Markdown."""
    fence = ''
    for line in text.splitlines():
        marker = re.match(r' {0,3}(`{3,}|~{3,})', line)
        if fence:
            if marker and marker[1].startswith(fence) and not line[marker.end():].strip():
                fence = ''
        elif marker:
            fence = marker[1]
        else:
            yield re.sub(r'(`+).*?\1', 'code', line)


def local_links(text):
    text = '\n'.join(prose(text))
    for match in chain(LINKS.finditer(text), DEFINITIONS.finditer(text)):
        link = match[1].strip()
        if link.startswith('<') and link.endswith('>'):
            link = link[1:-1]
        if not link or link.startswith(('#', '//')) or re.match(r'^[A-Za-z][A-Za-z0-9+.-]*:', link):
            continue
        yield link, unquote(link.split('#', 1)[0])


def skill_markdown(name):
    return name.startswith('skills/') and name.endswith('.md')


def active_doc(name):
    return name.endswith('.md') and (
        '/' not in name or name.startswith(('docs/user/', 'docs/maintainers/')))


def link_errors(contents, index, all_files, changed):
    directories = {str(parent) for name in index for parent in PurePosixPath(name).parents}
    affected_targets = changed | {str(parent) for name in changed for parent in PurePosixPath(name).parents}
    for name, data in sorted(contents.items()):
        skill = skill_markdown(name)
        if not skill and not active_doc(name):
            continue
        for link, path in local_links(data.decode('utf-8')):
            target = posixpath.normpath(posixpath.join(posixpath.dirname(name), path))
            if name not in changed and target not in affected_targets and not (all_files and skill):
                continue
            if skill and not target.startswith('/'.join(name.split('/')[:2]) + '/'):
                yield f'{name}: link leaves its installed skill: {link}'
            elif target not in index and (skill or target not in directories):
                yield f'{name}: broken local link {link} ({target})'


def check(all_files, base=None):
    changed = set(git_paths(git('diff', '--cached', '--name-only', '-z', '--no-renames',
                                *([base] if base else []), '--')))
    return snapshot_errors(index_files(), changed, all_files)


def snapshot_errors(index, changed, all_files=False):
    entries = sorted(name for name in index if re.fullmatch(r'skills/[^/]+/SKILL\.md', name))
    protected = set(PROTECTED).union(*PROTECTED.values())
    markdown = {name for name in index if skill_markdown(name) or active_doc(name)}
    contents = index_bytes(index, markdown | protected)
    return [*protected_errors(contents, entries), *link_errors(contents, index, all_files, changed)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--all', action='store_true', help='check every installed-skill link')
    parser.add_argument('--base', help='also check paths changed since this commit (CI)')
    args = parser.parse_args()
    problems = check(args.all, args.base)
    for problem in problems:
        print(problem)
    print(f'Staged source checks: {len(problems)} issue(s)')
    return bool(problems)


if __name__ == '__main__':
    raise SystemExit(main())
