"""Freeze only sources matching a selected Git commit, including exported trees."""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path
import subprocess
import tarfile

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--repo', type=Path, help='Git repository for a clean export')
parser.add_argument('--commit', default='HEAD', help='revision to verify (default HEAD)')
args = parser.parse_args()
if not args.repo and not (root / '.git').exists():
    parser.error('For an exported tree supply --repo and select the source with --commit')
repo = (args.repo or root).resolve()
commit = subprocess.check_output(
    ['git', '-C', str(repo), 'rev-parse', '--verify', '--end-of-options', args.commit + '^{commit}'],
    text=True).strip()
print('Release input:', commit, flush=True)
manifest = subprocess.check_output([
    'node', str(root / 'tools/installer/update-manifest.mjs'), '--verify', str(repo), commit])
files = json.loads(manifest)['files']
buf = io.BytesIO()
with tarfile.open(fileobj=buf, mode='w', format=tarfile.USTAR_FORMAT) as archive:
    for name in sorted([*files, 'MANIFEST.json']):
        data = manifest if name == 'MANIFEST.json' else (root / name).read_bytes()
        if name in files and hashlib.sha256(data).hexdigest() != files[name]:
            raise ValueError(f'Input changed during freeze: {name}')
        info = tarfile.TarInfo(name)
        info.size = len(data)
        archive.addfile(info, io.BytesIO(data))
payload = gzip.compress(buf.getvalue(), mtime=0)
outputs = {'MANIFEST.json': manifest, 'forgeflow-payload.tgz': payload,
           'forgeflow-payload.sha256': (hashlib.sha256(payload).hexdigest() + '\n').encode('ascii')}
for name in outputs:
    path = root / name
    if path.is_symlink() or (path.exists() and not path.is_file()):
        raise ValueError(f'Unsafe output: {name}')
for name, data in outputs.items():
    (root / name).write_bytes(data)
