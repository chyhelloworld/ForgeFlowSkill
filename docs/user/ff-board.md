# 在本地项目生成 FF 看板快照

在 Orca 的 PowerShell 终端运行。先准备好 Node.js（本次使用 v24）和这份 FF 源码候选。项目里不用安装技能、DSH 或 Orca 插件，也不用联网。已发行包和仅装技能的目录不保证包含这个入口。

## 从空目录或没有意图索引的项目开始

将第一行改成 FF 源码中脚本的实际位置，第二行指定自己的项目根目录。不要把 FF 源码目录当成待查看的项目。

```powershell
$ff = 'E:\github\ForgeFlowSKill\source\tools\ff-board.mjs'
$project = 'D:\工作区\登记项目'
node $ff --workspace $project --takeover
```

这次只在终端预览。没有索引时，需求和验收未知。没有可统计的任务时，`tasks.progress` 中的完成数和总数都是 `null`，原因见 `reason`。项目已有现状或目标说明时，可分别追加 `--architecture-doc 当前.md` 或 `--target-doc 目标.md`，只引用所选文档。

确认要在该项目保存后运行以下两行。以后在原计划里更新任务，用相同参数再次生成并重读。只看上一次结果时只运行第二行，也可以在 Orca 里直接打开这个 JSON 文件。

```powershell
node $ff --workspace $project --takeover --write
Get-Content -LiteralPath (Join-Path $project '.forgeflow/board.json') -Raw -Encoding utf8
```

## 已有意图索引和绑定的架构图

默认按顺序查找项目内的 `planning/intent-view-links.json` 和 `source/planning/intent-view-links.json`。两个都存在时建议明确指定。下例按项目根目录指定索引和与其绑定的架构文档。没有图时去掉图参数。

```powershell
$inputs = @('--workspace', $project, '--intent', 'intent-view-links.json', '--architecture-graph', 'architecture.md')
node $ff @inputs
node $ff @inputs --write
```

- 每次按本次参数重新生成。更新时保留同一组输入，省略图参数会去掉图。指定图无法绑定时可预览原因，写入会失败。命令失败后请先查终端错误，原快照仍是上次结果。相同内容不重写。
- `--source-root source` 影响索引中的相对引用。勾选统计始终来自工作区根的 `openspec/changes` 活动变更。勾选数只表示任务记录，业务验收须另查。图的 `gaps` 中 `required: false` 表示非必需项。
- 保留源码相对路径即可离线使用这四个文件：`tools/ff-board.mjs`、`dsh-plugin/generate-board.mjs`、`dsh-plugin/architecture-input.mjs`、`dsh-plugin/render-architecture.mjs`。目录名来自共用代码，运行 JSON 入口不会注册宿主。已有 DSH 交互图和 HTML 导出继续按[原入口说明](../../dsh-plugin/README.md)使用。

## 可选的过程记录（源码调用方）

已有结构化记录时，在上述带索引的命令追加 `--records-stdin`，由获准的调用方把一个 UTF-8 JSON 对象通过标准输入传入。默认仍只预览。没有这些工具或只有文字材料时省略该选项，无需补建台账。命令不会启动检查工具。更新同一份带过程的快照时需再次传入报告，省略后重新生成只含基本资料。

- `intent` 使用本项目 `tools/workflow/intent_view.py --root 项目绝对路径 --index 项目相对索引 --json` 的完整结果。传入明确对应的 `sourceRevision` 和 `goalRevision`，分别代表索引来源与当前目标，不从两者名称推导对应。程序对照根目录、索引、引用及已读文件的内容摘要。来源变化时重新核实，不能拿旧报告覆盖。仅有验收结果时保留 PASS 或 FAIL 的原记录，当前适用性未知。
- 可选的 `goal` 使用同项目 `ff-goal-status.mjs` 导出函数 `goalStatus` 的 JSON 结果，并传入 `checkpoint: {ref, sha256}` 指向本次使用的项目内原交接文件。动作编号须对应原任务。显示目标工具上次查询的时间与操作判断，检查点和外部回执可能已变化。当前适用性需重新核对，不能据此声称业务通过。历史状态只供接手核对。
- 可选的 `refs` 是本次明确允许读取的项目相对 JSON 证据文件名数组，限索引 `evidence_refs` 和报告中同时出现的原件。只在原证据已有 `observations` 数组时使用。每条取 `id, requirementId, acceptanceId, sourceRevision, goalRevision, scope, result, summary`，按需取 `at, actionId, change, reason, impact, nextStep, retests, invalidatedBy, question`。短字段限 400 字符。使用 PASS、FAIL、PLAN、CHANGE、QUESTION、DECISION、GAP 分开表达结果、计划、改动、询问、决定和缺口。DECISION 的 question 只用于明确仍待决定的问题。文字描述本身不改变结果。配对限同一要求与验收、同版、同条件，复验要有改动说明与原失败编号，且原验收须记录 PASS。未配对的相反结果保留。明确失效原因用 invalidatedBy，未失效时省略此字段。若已提供但超长、为空或类型不符，仍保留失效提示，不能用来解除失败。旧材料无这些字段时只显示可核对的部分。

报告来自调用方，文件摘要用于发现输入变化，不能鉴定报告作者、设备或实际效果。仅对可信本机材料使用，输出前检查快照中可见的短描述和引用。目标查询时点只标识上次报告，不作为业务观察或资料截止时间。快照不含原始整份报告或额外工程状态文件。右栏大小限制见[插件说明](../../orca-plugin/README.md)。
