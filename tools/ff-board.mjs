#!/usr/bin/env node
// Run from a separate FF source checkout. The target needs no host installation.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { buildBoard, parseArgs, writeBoard } from '../dsh-plugin/generate-board.mjs';

const short = value => typeof value === 'string' && value.trim() && value.length <= 400 ? value : null;
const one = (rows, id) => {
  const matches = rows.filter(row => row.id === id);
  return matches.length === 1 ? matches[0] : null;
};

// Consume existing reports in memory. Never execute a checker or follow an arbitrary report link.
function projectRecords(board, input, workspace, checkInput) {
  const { intent, goal, checkpoint, sourceRevision, goalRevision, refs = [] } = input;
  const reject = () => { throw new Error('记录与当前项目、索引、修订或来源不符，请重新核对原件'); };
  if (!short(sourceRevision) || sourceRevision !== board.intent.source_revision ||
      intent?.format !== 'intent-view-v1' || intent.root !== workspace ||
      intent.declared_source_revision !== sourceRevision || intent.index !== board.intent.ref ||
      !Array.isArray(refs)) reject();
  function read(ref, digest) {
    if (!short(ref) || /[\\:#]/.test(ref) || path.isAbsolute(ref) || ref.split('/').includes('..')) reject();
    const file = checkInput(path.join(workspace, ref));
    if (!fs.statSync(file).isFile()) reject();
    const bytes = fs.readFileSync(file);
    if (createHash('sha256').update(bytes).digest('hex') !== digest) reject();
    return bytes;
  }
  const checked = ref => read(ref, intent.observed_sha256[ref]);
  checked(intent.index);
  const rows = [], tasks = [];
  for (const req of intent.requirements) {
    const parent = one(board.requirements, req.id);
    if (!parent || parent.ref !== req.source.ref || req.source.problem) continue;
    checked(parent.ref.split('#')[0]);
    for (const task of req.tasks) {
      const original = one(board.tasks.items, task.id);
      if (!original?.requirement_ids.includes(req.id) || !original.progress_ref ||
          task.progress_source.problem || original.progress_ref !== task.progress_source.ref ||
          original.ref !== task.source.ref || task.source.problem) continue;
      checked(original.progress_ref.split('#')[0]);
      tasks.push({id:task.id, requirementId:req.id, ref:original.progress_ref, progress:short(task.progress)});
    }
    for (const result of req.acceptance) {
      const a = one(board.acceptance, result.id);
      if (!a?.requirement_ids.includes(req.id) || !a.result_ref || a.result_ref !== result.result_source.ref ||
          result.result_source.problem || result.source.problem || a.ref !== result.source.ref) continue;
      checked(a.ref.split('#')[0]);
      checked(a.result_ref.split('#')[0]);
      const observations = [];
      for (const ref of new Set(a.evidence_refs)) {
        if (!refs.includes(ref) || !result.evidence.some(e => e.ref === ref && !e.problem)) continue;
        const data = JSON.parse(checked(ref));
        for (const x of data.observations || []) {
          if (x.acceptanceId !== a.id || x.requirementId !== req.id || !short(x.scope) ||
              !short(x.summary) || !short(x.id) || !short(x.sourceRevision) || !short(x.goalRevision)) continue;
          const fields = ['id','scope','summary','sourceRevision','goalRevision','at','change','reason','nextStep',
            'retests','decision','question','impact','actionId'];
          observations.push({ref, ...Object.fromEntries(fields.map(k => [k, short(x[k])])),
            // Losing the explanation must never restore the result.
            invalidatedBy: Object.hasOwn(x,'invalidatedBy') ? short(x.invalidatedBy) || '原因无法显示，请核对原件' : undefined,
            result: ['PASS','FAIL','PLAN','CHANGE','QUESTION','DECISION','GAP'].includes(x.result) ? x.result : 'UNKNOWN'});
        }
      }
      rows.push({requirementId:req.id, acceptanceId:a.id, ref:a.result_ref, observations,
        recorded:['PASS','FAIL'].includes(result.recorded_result) ? result.recorded_result : 'unknown'});
    }
  }
  const records = {sourceRevision, goalRevision:short(goalRevision), rows, tasks};
  if (goal) {
    const raw = JSON.parse(read(checkpoint.ref, checkpoint.sha256));
    if (goal.execution.lastRecordedState === 'running' && raw.progress?.execution?.state !== 'running') reject();
    // Match projectGoalStatus using the checkpoint itself, not the report's action list.
    const id = raw.progress?.currentActionId;
    const currentActionId = typeof id === 'string' && id.trim() && Array.isArray(raw.actions) &&
      raw.actions.some(action => action?.id === id) ? id : null;
    if (raw.projectRoot !== workspace || !short(goalRevision) || goal.goal.currentRevision !== goalRevision ||
        goal.goal.recordedRevision !== raw.goalRevision || goal.currentActionId !== currentActionId) reject();
    // The caller supplied a historical query, not a live inspection of external receipts.
    records.queriedAt = short(goal.times?.queriedAt);
    const effective = goal.progress?.lastEffectiveProgress;
    if (raw.goalRevision === goalRevision && goal.progress?.state === 'RECORDED' && effective) {
      for (const task of tasks) {
        if (effective.actionIds.includes(task.id) && one(goal.actions, task.id)?.status === 'VERIFIED' &&
            one(raw.actions, task.id)?.state === 'done') {
          task.receipt = {at:short(effective.at), ref:checkpoint.ref};
        }
      }
    }
    const action = one(goal.actions, goal.currentActionId);
    const original = one(raw.actions, goal.currentActionId);
    if (action && original && short(action.id) && short(action.title) && original.title === action.title && one(board.tasks.items,action.id)) {
      records.last = {ref:checkpoint.ref, id:action.id, title:short(action.title), revision:short(raw.goalRevision),
        at:short(goal.execution.observedAt), running:goal.execution.lastRecordedState === 'running',
        blocker:short(original.blocker), nextStep:short(original.nextStep || raw.progress.nextStep),
        status:short(action.status)};
    }
  }
  return records;
}

function run(args) {
  const records = args.includes('--records-stdin');
  const options = parseArgs(args.filter(arg => arg !== '--records-stdin'));
  if (options.help) {
    console.log('node tools/ff-board.mjs --workspace DIR [--intent FILE] [--source-root DIR] [--architecture-doc FILE]... [--architecture-graph FILE] [--takeover [--target-doc FILE]...] [--records-stdin] [--write]');
    console.log('默认预览 JSON。无索引时显式选 --takeover。--write 更新工作区 .forgeflow/board.json。');
    return;
  }
  if (!options.workspace || args.filter(arg => arg === '--workspace').length !== 1) {
    throw new Error('请用 --workspace 明确指定一个项目根目录');
  }
  if (options.html) throw new Error('HTML 导出请使用 generate-board.mjs');
  const workspace = fs.realpathSync(options.workspace);
  if (!fs.statSync(workspace).isDirectory()) throw new Error('工作区必须是目录');
  const checkInput = file => {
    const relative = path.relative(workspace, fs.existsSync(file) ? fs.realpathSync(file) : file);
    if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
      throw new Error('输入必须在当前工作区内');
    }
    return file;
  };
  const board = buildBoard({ ...options, workspace, checkInput });
  if (records) board.records = projectRecords(board, JSON.parse(fs.readFileSync(0, 'utf8')), workspace, checkInput);
  const progress = board.tasks.progress;
  // The legacy producer encodes an empty checklist as 0/0 with a reason.
  if (progress.total === 0) progress.done = progress.total = null;
  if (!options.write) {
    console.log(JSON.stringify(board, null, 2));
    return;
  }
  if (options.architectureGraph && !board.architecture.graph) throw new Error(board.architecture.note);
  const missing = board.architecture.items.find(item => !item.exists);
  if (missing) throw new Error('缺少指定文档 ' + missing.ref);
  const status = progress.total === null ? '进度未知（' + progress.reason + '）' : '任务勾选 ' + progress.done + '/' + progress.total;
  console.log(writeBoard(workspace, board), status, board.intent.ref ? '业务验收未判定' : '无索引，需求及验收未知');
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error('ff-board: ' + error.message);
  process.exitCode = 1;
}
