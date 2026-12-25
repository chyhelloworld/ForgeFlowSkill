// Static workflow wording and distribution checks. These do not test host behavior.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { regularFiles } from '../files.mjs';

const root = new URL('../../../', import.meta.url);
const read = file => fs.readFileSync(new URL(file, root));
const readText = file => read(file).toString('utf8');
const intent = 'docs/maintainers/INTENT-LOOP.md';
const canonicalFiles = ['ROUTING.md', intent];

const tiers = [
  /微型微调（Micro）/,
  /常规研发切片（Standard Dev Slice）/,
  /高危\/发布变更（High-Risk \/ Release）/,
  /安全和数据完整性要求不因差异小而降级/,
];
const gateModes = [
  /`dev`（研发演进期）[^。\n]*安全单测[^。\n]*真实后端主流程[^。\n]*轻量备份[^。\n]*在适用的目标数据库版本上做增量 SQL 幂等实跑（用同一输入重跑验证幂等，确认既有表结构与数据保全）/,
  /全量灾备冷恢复、断电故障矩阵、旧版降级回切留到 `release`（对外上线前）[^。\n]*回退、全量回归和上线准入/,
  /过时门禁，须经用户明确拍板并在项目现行计划或约定记录决议后才正式退役/,
  /仍有效的门禁照常执行，退役项停止重复演练/,
];
const reviewRounds = [
  /编码前方案简审默认 1 审 \+ 最多 1 次修订。修订后若仍有实质分歧或未决取舍，立即暂停 AI 互审/,
  /切片复核中，同一问题连续 2 轮复核仍未收敛或只剩边缘假设争议时，必须暂停 AI 互审/,
  /两种暂停均须[^。\n]*2～3 个通俗选项[^。\n]*风险和代价[^。\n]*交用户裁决。核心证据缺口保持待验证，不能签通过。轮次或 token 上限不能强制放行/,
];
const contextBudget = [
  /活动入口文档各控制在 1 页以内/,
  /过时历史按阶段移至 `history\/` 或归档文档，保留原文、原始失败与证据/,
];
const progressRules = [
  /启用 FF policy v2 的 `progress` 契约时，`tasks\.md` 中的任务行只写纯勾选 `- \[ \] T1` \/ `- \[x\] T1`/,
  /先核对有效 FF policy 的 `paths` 是否将 `tasks\.md` 纳入内容哈希，适用于 v1 和 v2，包括未启用 `progress` 的情形/,
  /仅当 `tasks\.md` 无此内容绑定且不受 v2 `progress` 纯勾选契约约束时，才把每片的 3～5 行短摘要和证据链接追加到 `tasks\.md` 的对应切片下/,
  /凡 `tasks\.md` 或稳定计划文件[^。\n]*被有效 policy 的 `paths` 纳入内容哈希，均按原契约维护，日常进展不得追加到这些文件/,
  /任务文件受纯勾选契约或内容绑定约束时，每片的短摘要和证据链接写在哈希产物范围之外的已授权进展或交接位置，保留原有回执绑定/,
];
const proportionalEvidence = [
  /核心风险必证[^。\n]*安全、权限、数据完整性和核心主流程真实运行/,
  /真实命令结果和关键差异为证，不默认产出成批 `stage\*\.json`、全仓哈希或无关容器盘点/,
  /独立审查只因有证据的核心缺陷、安全或权限破坏、数据完整性问题或主流程失败而阻断/,
  /核心证据缺口保持待验证，不能签通过/,
  /缺少非必要过程 JSON、无关外围盘点或 P3 \/ 纯猜测建议不得打回已走通的核心功能/,
];
const canonicalRules = [
  ...tiers,
  /执行者直接按真实入口自验生效，无需单开方案前审或全边界独立复核/,
  /微调也不读凭据、不破坏数据、不越权提交/,
  /受影响模块的定向单测与真实后端主流程验证/,
  /切片末尾一次独立只读 `ff-review`/,
  /修复只复核发现及影响链/,
  /核心引擎替换、破坏性数据迁移、认证\/权限\/外部写回安全边界变化/,
  /编码前做独立简审，完整上线前门禁在 `release` 里程碑执行/,
  ...gateModes,
  ...reviewRounds,
  ...contextBudget,
  ...progressRules,
  ...proportionalEvidence,
];

const skillRules = {
  'ff-intake/SKILL.md': [...tiers, ...contextBudget, ...progressRules],
  'ff-spec/SKILL.md': [...tiers, /内联一句行为和真实入口验收/, /一次切片末独立只读/],
  'ff-plan/SKILL.md': [...tiers, ...gateModes, ...reviewRounds, ...contextBudget, ...progressRules],
  'ff-plan/references/full-workflow.md': [...gateModes, ...reviewRounds, ...progressRules],
  'ff-implement/SKILL.md': [...tiers, ...gateModes, ...reviewRounds, ...contextBudget, ...progressRules, ...proportionalEvidence],
  'ff-implement/references/full-workflow.md': [...tiers, ...gateModes, ...reviewRounds, ...progressRules, ...proportionalEvidence],
  'ff-review/SKILL.md': [...tiers, ...gateModes, ...reviewRounds, ...proportionalEvidence],
  'ff-review/references/full-workflow.md': [...reviewRounds],
  'ff-review/references/reviews.md': [...tiers, ...gateModes, ...reviewRounds, ...proportionalEvidence],
  'ff-review/references/review-handoff.md': proportionalEvidence,
  'ff-handoff/SKILL.md': [...contextBudget, ...progressRules],
};

function check(file, content, rules) {
  for (const rule of rules) assert.match(content, rule, file + ' is missing ' + rule);
}

test('routing and the intent contract define all five lean workflow rules', () => {
  for (const file of canonicalFiles) check(file, readText(file), canonicalRules);
});

test('workflow skills and references apply the relevant rules', () => {
  for (const [file, rules] of Object.entries(skillRules)) {
    const relative = 'skills/' + file;
    check(relative, readText(relative), rules);
  }
});

const skillFiles = regularFiles(fileURLToPath(root), 'skills');
const lifecycle = 'docs/maintainers/SPEC-LIFECYCLE.md';
const blanketPreReview = [
  /主要用户路径[\s/、，,]+数据迁移[\s/、，,]+安全边界[\s/、，,]+验收口径变化/u,
  /(?:触及|修改|变更|影响)主要用户路径[^。；\n]{0,20}(?:必须|一律|都须|均须|就须|也须|须)[^。；\n]{0,24}(?:前审|提前审|先审方案|编码前[^。；\n]{0,8}审|实施前[^。；\n]{0,8}审)/u,
];

function checkNoBlanketPreReview(file, content) {
  for (const rule of blanketPreReview) {
    assert.doesNotMatch(content, rule, file + ' requires blanket pre-coding review');
  }
}

test('active workflow entries agree on risk-based review timing', () => {
  const userDocs = regularFiles(fileURLToPath(root), 'docs/user');
  const entries = [
    ...canonicalFiles, lifecycle, 'docs/FF-中文使用手册.md',
    ...skillFiles.filter(file => file.endsWith('.md')),
    ...userDocs.filter(file => file.endsWith('.md')),
  ];
  for (const file of entries) checkNoBlanketPreReview(file, readText(file));

  const routedEntries = [
    'skills/ff-plan/references/slicing.md',
    'skills/ff-intake/references/full-workflow.md',
    'skills/ff-deliver/SKILL.md',
    'docs/user/capabilities.md',
  ];
  for (const file of routedEntries) {
    check(file, readText(file), [
      ...tiers.slice(0, 3),
      /主要用户路径[^。\n]*走(?:阶段末审查|此路径)/,
      /核心引擎替换、破坏性数据迁移、认证\/权限\/外部写回安全边界变化或对外生产发布/,
      /用户[^。\n]*门禁[^。\n]*仍须满足/,
    ]);
  }
});

test('appending blanket pre-coding review wording is rejected even when the valid rules remain', () => {
  const file = 'skills/ff-plan/references/slicing.md';
  const content = readText(file);
  for (const contradiction of [
    '核心替换、主要用户路径/数据迁移/安全边界/验收口径变化须提前独立审方案。',
    '触及主要用户路径必须在编码前独立审查。',
  ]) {
    assert.throws(() => checkNoBlanketPreReview(file, content + '\n' + contradiction), {
      code: 'ERR_ASSERTION',
    });
  }
});

const uncheckedProgressRoute = /未启用(?:该|`progress`| progress | policy v2 progress )契约时，[^。\n]*摘要和证据链接[^。\n]*直接(?:写在|追加到)普通 `tasks\.md`/;

function checkProgressRouting(file, content) {
  check(file, content, progressRules);
  assert.doesNotMatch(content, uncheckedProgressRoute, file + ' routes progress without checking content bindings');
}

test('active progress guidance respects content bindings in both policy versions', () => {
  const entries = [
    ...canonicalFiles,
    lifecycle,
    'docs/FF-中文使用手册.md',
    ...Object.entries(skillRules)
      .filter(([, rules]) => rules.includes(progressRules[0]))
      .map(([file]) => 'skills/' + file),
    ...skillFiles.filter(file => /\/(?:intent-loop|spec-lifecycle)\.md$/.test(file)),
  ];
  for (const file of entries) checkProgressRouting(file, readText(file));
});

test('excluding bound tasks or appending the old unchecked route is rejected', () => {
  const file = 'ROUTING.md';
  const content = readText(file);
  checkProgressRouting(file, content);

  for (const [original, mutation] of [
    ['v1 和 v2', 'v2'],
    ['，包括未启用 `progress` 的情形', ''],
    ['无此内容绑定且', ''],
  ]) {
    const changed = content.replace(original, mutation);
    assert.notEqual(changed, content, original);
    assert.throws(() => checkProgressRouting(file, changed), { code: 'ERR_ASSERTION' });
  }

  const staleRoute = '未启用该契约时，每片的 3～5 行短摘要和证据链接直接写在普通 `tasks.md` 的对应切片下。';
  assert.throws(() => checkProgressRouting(file, content + '\n' + staleRoute), { code: 'ERR_ASSERTION' });
});

test('all ten intent-loop references match the canonical bytes', () => {
  const copies = skillFiles.filter(file => file.endsWith('/intent-loop.md'));
  assert.equal(copies.length, 10);
  const expected = read(intent);
  for (const copy of copies) assert.deepEqual(read(copy), expected, copy);
});

test('all review handoff references carry identical bytes', () => {
  const original = 'skills/ff-review/references/review-handoff.md';
  const copies = skillFiles.filter(file => file.endsWith('/review-handoff.md'));
  assert.deepEqual(copies.sort(), [
    'skills/ff-implement/references/review-handoff.md',
    original,
  ]);
  const expected = read(original);
  for (const copy of copies) assert.deepEqual(read(copy), expected, copy);
});

test('removing or inverting any canonical rule is rejected by the same check', () => {
  for (const file of canonicalFiles) {
    const content = readText(file);
    for (const rule of canonicalRules) {
      const changed = content.replace(new RegExp(rule.source, 'g'), '可忽略这条规则');
      assert.notEqual(changed, content, rule.toString());
      assert.throws(() => check(file, changed, [rule]), {
        code: 'ERR_ASSERTION',
        message: file + ' is missing ' + rule,
      });
    }
  }
});

test('progress copies keep the same authorization and unreadable-policy boundaries', () => {
  const line = readText(intent).split('\n').find(row => row.includes('先核记录模式和授权'));
  assert.match(line, /沿用已有授权，不重复请示，本次限制优先/);
  assert.match(line, /只读、模式 0 或未经授权保存.*策略读取失败不能当作未配置.*不自建文件/);
  for (const file of ['ROUTING.md', lifecycle, 'docs/FF-中文使用手册.md',
    ...['intake', 'plan', 'implement', 'handoff'].map(role => `skills/ff-${role}/SKILL.md`),
    ...['plan', 'implement'].map(role => `skills/ff-${role}/references/full-workflow.md`)]) {
    assert.ok(readText(file).includes(line), file);
  }
});

test('review entry and user guide carry the backend decision from the local review reference', () => {
  const rule = readText('skills/ff-review/references/reviews.md').split('\n')
    .find(row => row.startsWith('按用户和项目更严格的要求执行'));
  assert.match(rule, /未配置或明确关闭.*启动前.*允许替换.*指定必用.*已调用失败.*保留原始失败.*仅总评.*原上下文/);
  for (const file of ['skills/ff-review/SKILL.md', 'docs/user/review-backends.md']) {
    assert.ok(readText(file).includes(rule), file);
  }
});
