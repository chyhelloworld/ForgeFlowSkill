import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { goalStatus } from './openspec/ff-goal-status.mjs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('standalone FF source files keep two host-free projects separate', () => {
  const source = fileURLToPath(new URL('../', import.meta.url));
  const root = fs.mkdtempSync(path.join(process.env.FF_TEST_ROOT || os.tmpdir(), 'ff-standalone-'));
  const a = path.join(root, '稽查 A');
  const b = path.join(root, '登记 B');
  const cli = 'tools/ff-board.mjs';
  const old = 'dsh-plugin/generate-board.mjs';
  const copy = (file, target) => {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(source, file), target);
  };
  for (const file of [cli, old, 'dsh-plugin/architecture-input.mjs', 'dsh-plugin/render-architecture.mjs']) {
    copy(file, path.join(root, file));
  }
  for (const file of ['architecture.md', 'intent-view-links.json', 'openspec/changes/synthetic-inspection/tasks.md']) {
    copy('iterations/0.11.0/pilot/' + file, path.join(a, file));
  }
  const task = path.join(b, 'openspec/changes/form/tasks.md');
  fs.mkdirSync(path.dirname(task), { recursive: true });
  fs.writeFileSync(task, '# 登记待核实');
  const run = (args, expected = 0, entry = cli) => {
    const result = spawnSync(process.execPath, [path.join(root, entry), ...args], { cwd: b, encoding: 'utf8' });
    assert.equal(result.status, expected, result.stderr);
    return expected ? result.stderr : result.stdout;
  };
  const A = ['--workspace', a, '--intent', 'intent-view-links.json', '--architecture-graph', 'architecture.md'];
  const B = ['--workspace', b, '--takeover'];
  const file = dir => path.join(dir, '.forgeflow/board.json');
  const read = dir => fs.readFileSync(file(dir), 'utf8');
  const preview = run(A);
  assert.equal(preview, run(A, 0, old));
  assert.equal(fs.existsSync(path.dirname(file(a))), false);
  assert.equal(fs.existsSync(path.dirname(file(b))), false);
  run([...A, '--write']);
  assert.equal(read(a), preview);
  const board = JSON.parse(read(a));
  assert.equal(board.format, 'ff-board-v1');
  assert.equal(board.tasks.progress.done, 2);
  assert.equal(board.tasks.progress.total, 2);
  assert.deepEqual(board.architecture.graph.gaps.map(g => g.required), [true, true, false]);
  assert.deepEqual(board.acceptance, []);
  assert.ok(board.tasks.items.every(t => !t.acceptance_ids.length));
  const time = fs.statSync(file(a)).mtimeMs;
  assert.match(run([...A, '--write']), /未变化/);
  assert.equal(fs.statSync(file(a)).mtimeMs, time);
  assert.match(run(['--write'], 1), /workspace/);
  assert.match(run(['--workspace', b, '--write'], 1), /takeover/);
  assert.equal(fs.existsSync(file(b)), false);
  assert.match(run([...B, '--write']), /进度未知/);
  const empty = JSON.parse(read(b));
  assert.equal(empty.intent.ref, null);
  assert.equal(empty.tasks.progress.total, null);
  assert.equal(empty.tasks.progress.done, null);
  assert.deepEqual(empty.sources, []);
  fs.writeFileSync(task, '- [ ] 登记');
  assert.equal(JSON.parse(run(B)).tasks.progress.total, 1);
  assert.deepEqual(JSON.parse(read(b)), empty);
  run([...B, '--write']);
  assert.equal(JSON.parse(read(b)).tasks.progress.done, 0);
  fs.writeFileSync(task, '- [x] 登记');
  run([...B, '--write']);
  const updated = read(b);
  assert.equal(JSON.parse(updated).tasks.progress.done, 1);
  assert.match(run([...B, '--intent', path.join(a, 'intent-view-links.json'), '--write'], 1), /工作区/);
  assert.match(run([...B, '--architecture-doc', 'absent.md', '--write'], 1), /缺少指定文档/);
  fs.symlinkSync(a, path.join(b, 'other'), 'junction');
  assert.match(run([...B, '--intent', 'other/intent-view-links.json', '--write'], 1), /工作区/);
  assert.equal(read(b), updated);
  fs.writeFileSync(path.join(a, 'architecture.md'), '# damaged');
  assert.match(run([...A, '--write'], 1), /未生成架构图/);
  fs.writeFileSync(path.join(a, 'intent-view-links.json'), '{');
  assert.match(run([...A, '--write'], 1), /JSON/);
  assert.equal(read(a), preview);
  assert.equal(fs.statSync(file(a)).mtimeMs, time);
  fs.rmSync(root, { recursive: true });
});
test('board accepts goalStatus without a current action but rejects a different action', t => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(process.env.FF_TEST_ROOT || os.tmpdir(), 'ff-action-')));
  t.after(() => fs.rmSync(root, { recursive: true }));
  const source = fileURLToPath(new URL('../', import.meta.url));
  const index = 'intent-view-links.json';
  fs.copyFileSync(path.join(source, 'iterations/0.11.0/pilot', index), path.join(root, index));
  const report = spawnSync('python', ['-B', '-X', 'utf8', path.join(source, 'tools/workflow/intent_view.py'),
    '--root', root, '--index', index, '--json'], { encoding: 'utf8' });
  assert.equal(report.status, 0, report.stderr);
  const intent = JSON.parse(report.stdout);
  const ref = 'checkpoint.json';
  const actions = ['T-input', 'T-output'].map(id => ({ id, title: id, state: 'pending' }));
  for (const currentActionId of [undefined, null, 'missing', '', 'T-input']) {
    const data = JSON.stringify({ version: 1, projectRoot: root, goalRevision: 'g1', actions,
      dependencies: [], progress: { currentActionId } });
    fs.writeFileSync(path.join(root, ref), data);
    let output = '';
    assert.equal(goalStatus(['--goal', ref, '--current-goal', 'g1', '--json'],
      { project: root, out: { write: chunk => output += chunk } }), 0);
    const goal = JSON.parse(output);
    assert.equal(goal.currentActionId, currentActionId === 'T-input' ? currentActionId : null);
    const checkpoint = { ref, sha256: createHash('sha256').update(data).digest('hex') };
    const run = status => spawnSync(process.execPath, [path.join(source, 'tools/ff-board.mjs'),
      '--workspace', root, '--intent', index, '--records-stdin'], { encoding: 'utf8',
      input: JSON.stringify({ intent, sourceRevision: intent.declared_source_revision, goalRevision: 'g1', checkpoint, goal: status }) });
    const result = run(goal);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).records.last?.id ?? null, goal.currentActionId);
    for (const wrong of goal.currentActionId ? [null, 'T-output'] : ['T-input']) {
      const rejected = run({ ...goal, currentActionId: wrong });
      assert.equal(rejected.status, 1);
      assert.match(rejected.stderr, /请重新核对原件/);
    }
  }
});
