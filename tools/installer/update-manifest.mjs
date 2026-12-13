// Fixture generation by default. The release packer always requests a pinned
// comparison and consumes stdout without touching the checked-in artifacts.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { regularFiles, excludedSource, sha, json } from './files.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const outputs = ['MANIFEST.json', 'forgeflow-payload.tgz', 'forgeflow-payload.sha256'];
const selected = name => !excludedSource(name) && !outputs.includes(name);
const [mode, repo, commit] = process.argv.slice(2);
if (mode && (mode !== '--verify' || !repo || !/^[a-f0-9]{40}$/.test(commit))) throw new Error('Expected --verify <repo> <full commit>');

if (!mode && fs.existsSync(path.join(root, '.git'))) throw new Error('Use pack-release.py in Git, or generate a test manifest in an exported fixture');

function committedFiles() {
  const listing = execFileSync('git', ['-C', repo, 'ls-tree', '-rz', commit], { encoding: 'utf8' });
  const files = new Map();
  for (const entry of listing.split('\0').filter(Boolean)) {
    const separator = entry.indexOf('\t');
    const header = entry.slice(0, separator), name = entry.slice(separator + 1);
    if (!selected(name)) continue;
    const [permissions, type, oid] = header.split(' ');
    if (!permissions.startsWith('100') || type !== 'blob') throw new Error('Unsupported Git entry: ' + name);
    files.set(name, oid);
  }
  return files;
}

const expected = mode ? committedFiles() : null;
const differences = [];
const files = Object.create(null);
for (const name of regularFiles(root).filter(selected)) {
  const bytes = fs.readFileSync(path.join(root, name));
  if (expected) {
    const blob = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    if (!expected.has(name)) differences.push('extra: ' + name);
    else if (expected.get(name) !== blob) differences.push('changed: ' + name);
    expected.delete(name);
  }
  files[name] = sha(bytes);
}
if (expected) for (const name of expected.keys()) differences.push('missing: ' + name);
if (differences.length) throw new Error('Release inputs differ from ' + commit + '\n' + differences.join('\n'));
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const manifest = { version, status: 'candidate-not-published', files };
if (mode) process.stdout.write(JSON.stringify(manifest, null, 2) + '\n');
else json(path.join(root, 'MANIFEST.json'), manifest);
