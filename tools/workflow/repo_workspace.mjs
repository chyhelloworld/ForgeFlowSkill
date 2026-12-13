// Own the disposable tree in this process and leave the logs alongside it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createFixtureDirectory, createTestWorkspace, fixtureBase } from '../installer/testing/workspace.mjs';

const [python, ...args] = process.argv.slice(2);
const root = fixtureBase(process.env.FF_TEST_ROOT || fs.realpathSync(os.tmpdir()));
const relative = path.relative(process.cwd(), root);
if (!relative || (!path.isAbsolute(relative) && relative.split(path.sep)[0] !== '..')) {
  throw new Error('FF_TEST_ROOT must be outside the source checkout.');
}
if (python === '--check-root') {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 20 || (major === 20 && minor < 19)) throw new Error('Node >=20.19 required');
  console.log('Node:', process.version, 'FF_TEST_ROOT:', process.env.FF_TEST_ROOT ||
    'unset (installer/OpenSpec, CI and release require it), system temp: ' + root);
  process.exit(0);
}
const logs = createFixtureDirectory('ff-repo-checks-', root);
const workspace = createTestWorkspace(logs);
console.error('Check logs:', logs);
console.error('Check fixtures:', workspace.directory);

const entry = fileURLToPath(new URL('./repo_checks.py', import.meta.url));
const child = spawnSync(python, ['-B', '-X', 'utf8', entry, '--workspace', workspace.directory, ...args],
  { stdio: 'inherit' });
const success = child.status === 0 && !child.error && !child.signal;
if (child.error) console.error(child.error.message);
process.exitCode = success ? 0 : 1;

let receipt = { status: 'RETAINED', directory: workspace.directory, reason: 'check result not successful' };
if (success) {
  try {
    receipt = workspace.cleanup({ apply: true, success: true });
  } catch (error) {
    receipt = error.cleanupResult;
    process.exitCode = 1;
  }
}
const record = JSON.stringify(receipt);
console.error(record);
fs.writeFileSync(path.join(logs, 'cleanup.log'), record + '\n');
