import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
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
