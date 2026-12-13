import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createFixtureDirectory } from '../testing/workspace.mjs';

test('freeze rejects extra and edited product files before writing any output', () => {
  const cwd = createFixtureDirectory('中文 release ');
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const pack = (...args) => spawnSync('python', ['-B', '-X', 'utf8', 'tools/installer/pack-release.py', ...args], { cwd, encoding: 'utf8' });
  fs.mkdirSync(path.join(cwd, 'tools/installer'), { recursive: true });
  for (const file of ['files.mjs', 'update-manifest.mjs', 'pack-release.py']) {
    fs.copyFileSync(new URL('../' + file, import.meta.url), path.join(cwd, 'tools/installer', file));
  }
  const write = (file, content) => fs.writeFileSync(path.join(cwd, file), content);
  write('package.json', '{"version":"1.0.0"}');
  write('产品.md', 'original');
  git('init', '-q');
  git('config', 'core.autocrlf', 'false');
  git('add', '.');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--no-gpg-sign', '-qm', 'fixture');
  const commit = git('rev-parse', 'HEAD');
  write('local.tmp', 'private');
  write('产品.md', 'changed');
  const rejected = pack();
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stderr, /local\.tmp/);
  assert.match(rejected.stderr, /产品\.md/);
  for (const file of ['MANIFEST.json', 'forgeflow-payload.tgz', 'forgeflow-payload.sha256']) {
    assert.equal(fs.existsSync(path.join(cwd, file)), false);
  }
  fs.unlinkSync(path.join(cwd, 'local.tmp'));
  write('产品.md', 'original');
  const accepted = pack('--commit', commit);
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.ok(accepted.stdout.includes(commit));
});
