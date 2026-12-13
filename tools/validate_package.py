#!/usr/bin/env python3
"""Read-only package checks. Requires PyYAML; no behavior or quality verdict."""
import hashlib
import json
from pathlib import Path
import re
import sys
import yaml
from workflow.check_source import local_links

def is_deliverable(path, root):
    parts = path.relative_to(root).parts
    if parts and parts[0] in {'.githooks', '.github', 'iterations', 'validation'}:
        return False
    if parts[:2] == ("evidence", "installer-coverage-raw"):
        return False
    if any(part in {".git", "__pycache__", ".pnpm-data", ".pnpm-cache", ".pnpm-store"} for part in parts):
        return False
    return parts[:3] not in {("tools", "openspec", ".build"), ("tools", "openspec", ".bootstrap")}

def current_skills(root):
    """Read the installed runtime's JSON literal without executing candidate JS."""
    state = (root / 'tools/installer/state.mjs').read_text(encoding='utf-8')
    entries = re.findall(r'^export const currentSkills = (.*);$', state, re.M)
    if len(entries) != 1:
        raise ValueError('expected one currentSkills JSON array')
    names = json.loads(entries[0])
    if (not isinstance(names, list) or not names or
            any(not isinstance(name, str) or not re.fullmatch('ff-[a-z-]+', name) for name in names)
            or names != sorted(set(names))):
        raise ValueError('expected unique sorted FF skill names')
    return names


def validate(root, *, frozen=True):
    expected_version=json.loads((root/'package.json').read_text(encoding='utf-8'))['version']
    errors=[]; checked={'skills':0,'local_links':0,'source_hashes':0,'manifest_files':0}
    def need(ok,msg):
        if not ok: errors.append(msg)
    skills=root/'skills'
    independent=json.loads((root/'skill-versions.json').read_text(encoding='utf-8'))
    need(isinstance(independent,dict),'independent skill versions must be an object')
    if not isinstance(independent,dict): independent={}
    for name, version in independent.items():
        need((skills/name/'SKILL.md').is_file(),f'unknown independent skill: {name}')
        need(isinstance(version,str) and bool(re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?',version)),f'invalid independent version: {name}')
    for folder in sorted(skills.iterdir()):
        if not folder.is_dir(): continue
        checked['skills']+=1
        source=(folder/'SKILL.md').read_text(encoding='utf-8')
        match=re.match(r'^---\n(.*?)\n---\n',source,re.S)
        need(bool(match),f'{folder.name}: frontmatter absent')
        if not match: continue
        data=yaml.safe_load(match.group(1))
        need(data.get('name')==folder.name,f'{folder.name}: name mismatch')
        need(bool(data.get('description')),f'{folder.name}: empty description')
        skill_version=independent.get(folder.name,expected_version)
        need(data.get('metadata',{}).get('version')==skill_version,f'{folder.name}: expected version {skill_version}')
        need((folder/'NOTICE.md').is_file(),f'{folder.name}: missing NOTICE')
        license_name = {'ff-design': 'LICENSE-IMPECCABLE', 'ff-architecture-review': 'LICENSE', 'ff-architecture-derive': 'LICENSE', 'ff-diagram': 'LICENSE', 'ff-writing-document': 'LICENSE'}.get(folder.name, 'LICENSE-MATT')
        need((folder/license_name).is_file(),f'{folder.name}: missing license')
        ui=yaml.safe_load((folder/'agents/openai.yaml').read_text(encoding='utf-8'))['interface']
        need(25<=len(ui['short_description'])<=64,f'{folder.name}: UI description length')
        need('$'+folder.name in ui['default_prompt'],f'{folder.name}: UI prompt invocation')
        for file in folder.rglob('*.md'):
            for link, local_path in local_links(file.read_text(encoding='utf-8')):
                checked['local_links']+=1
                target=(file.parent/local_path).resolve()
                need(target.is_relative_to(folder.resolve()),f'{file}: external local dependency {link}')
                need(target.is_file(),f'{file}: broken link {link}')
    try:
        expected = current_skills(root)
        actual = sorted(p.name for p in skills.iterdir() if p.is_dir())
        need(actual == expected, f'skill inventory mismatch: {sorted(set(actual) ^ set(expected))}')
    except (OSError, ValueError) as error:
        errors.append(f'invalid skill inventory: {error}')
    cases=json.loads((root/'evaluations/scenarios.json').read_text(encoding='utf-8'))['cases']
    ids=[c['id'] for c in cases]
    need(len(ids)==len(set(ids)), 'duplicate evaluation case IDs')
    need(set(['E07','E08','E09','E10','E11','E12','E13','E14','E15','E16','E17','E18','E21','E22','E23','E24','E25','E33','E34','E35','E36','E37','E38']).issubset(ids), 'missing required workflow or method scenarios')
    installed={p.name for p in skills.iterdir() if p.is_dir()}
    for case in cases:
        need(bool(case.get('prompt')) and len(case.get('criteria', []))==3 and bool(case.get('critical_failures')), f"invalid scenario: {case.get('id')}")
        need(set(case.get('skills', [])).issubset(installed), f"unknown scenario skill: {case.get('id')}")
    checked['scenarios']=len(cases)
    sources=json.loads((root/'provenance/sources.json').read_text(encoding='utf-8'))
    for entry in sources['sources']+[sources['ff_baseline']]:
        p=root/entry['path'];checked['source_hashes']+=1
        need(p.is_file() and hashlib.sha256(p.read_bytes()).hexdigest()==entry['sha256'],f'source changed: {p}')
    manifest=root/'MANIFEST.json'
    if frozen and manifest.exists():
        manifest_data=json.loads(manifest.read_text(encoding='utf-8'))
        need(manifest_data.get('version')==expected_version,'manifest version mismatch')
        listed=manifest_data['files']
        actual={p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file() and p!=manifest and p.name not in {'forgeflow-payload.tgz','forgeflow-payload.sha256'} and is_deliverable(p, root)}
        need(actual==set(listed),'manifest file set mismatch')
        for rel in sorted(set(listed) - actual):
            errors.append(f'manifest lists missing or excluded path: {rel}')
        for rel in sorted(actual - set(listed)):
            errors.append(f'manifest is missing source path: {rel}')
        for rel, expected in listed.items():
            p=root/rel;checked['manifest_files']+=1
            need(p.is_file() and hashlib.sha256(p.read_bytes()).hexdigest()==expected,f'manifest mismatch: {rel}')
    elif frozen: errors.append('MANIFEST.json missing')
    return {'kind':'static-package-validation' if frozen else 'static-source-validation','checks':checked,'errors':errors,'passed':not errors,'limits':'Static checks only.'}

if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--source', action='store_true', help='check source without requiring a fresh frozen manifest')
    parser.add_argument('--list-skills', action='store_true', help='print verified source skill names as JSON')
    args = parser.parse_args()
    try: result=validate(args.root.resolve(), frozen=not (args.source or args.list_skills))
    except Exception as exc: result={'kind':'static-package-validation','passed':False,'errors':[str(exc)]}
    if args.list_skills and result['passed']:
        print(json.dumps(current_skills(args.root.resolve())))
        sys.exit(0)
    print(json.dumps(result,ensure_ascii=False,indent=2))
    sys.exit(0 if result['passed'] else 1)
