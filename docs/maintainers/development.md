# 开发与维护

先读 [当前能力](../user/capabilities.md)、[路由约定](../../ROUTING.md)，核对 Git 分支、dirty/untracked、当前需求与授权。文档整理不授予业务改动、发布、部署或升级其他项目安装的权限。

## 目录与约定

| 位置 | 用途 |
| --- | --- |
| `skills/` | 用 `python -X utf8 tools/validate_package.py . --list-skills` 查看通过源码校验的技能名 JSON 数组，冻结后对照[发行清单](../../MANIFEST.json)，保留 SKILL.md、agents/openai.yaml、references、NOTICE 与 LICENSE 的发现/依赖布局 |
| `tools/installer/`、`installer.mjs`、`bin/` | 安装、打包与项目内运行入口 |
| `tools/openspec/` | 固定 CLI 来源、构建和补丁；[来源与构建说明](../../tools/openspec/README.md) |
| `docs/user/` | 安装、能力/场景与可选方法；中文主手册/离线 HTML/图源为兼容现有脚本保留在 docs 根 |
| `planning/`、`iterations/` | 既有计划和按版本迭代记录；不是当前授权的替代品 |
| `validation/`、`evidence/`、`provenance/` | 历史原始运行、指标与来源快照，保持路径和字节；[证据目录](../archive/README.md) |

[生命周期契约](SPEC-LIFECYCLE.md)与[旧状态迁移](../../MIGRATION.md)保留原基线版本标识，描述 FF 原生门禁和兼容边界；已安装项目业务入口用 `.forgeflow/ff-spec.mjs`，源码构建入口用 `tools/openspec/ff-spec.mjs`。不要把迁移文档的旧版本号当当前包版本。

[当前能力](../user/capabilities.md)列出当前版本和技能总数，冻结后核对发行清单。历史路由从九个主职责和三个按需方法起步，增加五项研究、复盘与写作方法后为 17 项，架构评估与推导依次为 18、19 项，图示为 20 项，工作文档为 21 项。落地页专项沿用设计技能。CHANGE-MAP 和 tools/openspec/README 保留实验基线。

Codex Goal 隔离候选的唯一契约是 [CODEX-GOAL-BRIDGE.md](CODEX-GOAL-BRIDGE.md)。五个接入技能中的 `references/goal-bridge.md` 必须与它逐字节相同且由各自 SKILL 条件路由；安装后不依赖仓库文档路径。旧工作流技能 metadata 沿用包版本；独立元能力版本按 skill-versions.json 显式登记并与该技能 metadata 核对，原 CLI 固定版本不变；原生实验和模拟行为不能互相替代。候选冻结后若再改源文件，须重新打包、核对哈希并重做受影响验证，不能改签既有安装证据。

## 验证入口

### 日常提交、推送和 PR

仅在维护 ForgeFlow 源码时从仓库根运行。安装 FF 到业务项目不会配置这些钩子。

1. 用 `python -B -X utf8 tools/workflow/hooks.py check` 只读查看 Git 钩子目录、启用状态与工作树数，核对脚本、Python 3.11+、Node 20.19+、PyYAML 和测试目录。
2. 单工作树且未配置其他钩子时，可一次运行 `python -B -X utf8 tools/workflow/hooks.py enable`。它只在本仓库设置 `core.hooksPath=./.githooks`。再次运行不会叠加。再用 `check` 确认显示 `active`，今后普通 `git commit` 和 `git push` 即触发检查。
3. 恢复原默认目录用 `python -B -X utf8 tools/workflow/hooks.py disable`，再用 `check` 核对。仅移除本地单值 `./.githooks`，旧手工配置 `.githooks` 保持不动。已有其他 hooksPath 或默认目录内自定义脚本时停止切换，保留原钩子并手动运行对应检查。

本地配置会被链接工作树共享。请在增加 worktree 前恢复默认。已有多个工作树时拒绝持久启停，避免改到他人的工作区。无钩子冲突时可按授权选择以下单次命令，结束后配置不变。仅提交时只需 Git 和 Python。

```sh
python -B -X utf8 tools/workflow/hooks.py commit -m "message"
python -B -X utf8 tools/workflow/hooks.py push origin HEAD
```

- 提交前运行 `python -B -X utf8 tools/workflow/check_source.py`，从 Git 索引核对共享技能副本和受影响的本地文件链接。覆盖单行内联链接和图片（含空标签）、可选引号标题和单行引用定义。普通内联路径支持一层成对括号，更深嵌套请用尖括号包住路径，忽略行内代码、围栏示例、外部地址和页内锚点。改名和删除同时检查指向旧路径的引用。这里只检查路径，未解析完整 Markdown 或核对未定义的引用标签。普通源码编辑可先提交，发布包在冻结时统一更新。
- 推送前按各分支实际推出的提交选择测试，只要有文件差异，就对待推提交重核共享副本与相关链接，即使没有选中测试组。未选中测试时不创建工作区。改 `tools/review/` 会跑审核程序测试，改 `skills/ff-review/` 会跑技能正文和分发检查，两类以上改动合并选测。安装分发变更会选测资源与清单枚举、首次安装及解包器。改示例 policy 会额外检查 v2 模板。完整安装回归由 CI 执行。
- 推送前选中 installer 或 OpenSpec 检查时，在执行 Git 的终端中设置 `FF_TEST_ROOT`（见下方示例）。启用钩子不会持久写入环境变量。缺少此配置会在创建运行目录前提示。仅运行文档等免配置检查时可直接推送。
- PR 使用 GitHub Actions 的 Windows 干净检出运行 `python -B -X utf8 tools/workflow/repo_checks.py ci --base 'HEAD^1'`。在本地直验单个提交时可用 `--base HEAD^`。CI 的安装检查只更新临时源码副本中的测试清单。权限不足的符号链接和依赖完整原生构建的适用测试会显示 SKIP。钩子可跳过。主干规则应按实际 PR 检查记录选择 GitHub Actions 的 `Windows source checks`（`.github/workflows/checks.yml` 中 ForgeFlow checks 的 windows 作业）。核对合并检出日志的 index 和 workflow 结果以及规则生效范围。仅有工作流不证明已阻止红灯合并。

在已核对源码根目录运行。Python 使用 UTF-8；临时目录、覆盖率、缓存与测试回执放源码外的项目内交接目录，避免写进 payload。installer 测试夹具统一放预先创建、绝对路径且无 symlink 祖先的 `FF_TEST_ROOT`，不再回落系统 temp。不要删除整个共享根目录。用下述 wrapper 只收尾本次创建的目录，默认预览；资源归属、失败现场、证据和备份边界见 [测试资源生命周期](TEST-RESOURCES.md)。

仓库的推送前、CI 和冻结检查只回收本轮独占且成功运行的源码导出和测试夹具。原始输出、耗时和清理回执与夹具分开保存。失败或有 `.ff-preserve` 的夹具保留。直接运行下方 installer wrapper 时，仍用 `--clean-success` 显式启用回收。

```powershell
# 在源码外使用已授权的测试目录。
$ffChecks = Join-Path (Split-Path -Parent $PWD.Path) '_verification/local-package-checks'
New-Item -ItemType Directory -Path $ffChecks -Force | Out-Null
$env:FF_TEST_ROOT = $ffChecks
python -B -X utf8 tools/validate_package.py . --source
python -X utf8 -m unittest discover -s tools/workflow -p "test_*.py" -v
node tools/installer/test-workspace.mjs
# 核对测试范围且仅需成功后回收临时夹具时，显式选择：
# node tools/installer/test-workspace.mjs --clean-success
node --test tools/review/ff-reviewer.test.mjs
python -X utf8 docs/build_manual_html.py
python -X utf8 docs/check_guide.py --check
```

wrapper 未传文件时会枚举 installer 的 `.test.mjs`，不依赖 PowerShell 展开 glob；指定子集时传实际文件路径，例如 `node tools/installer/test-workspace.mjs --clean-success -- tools/installer/tests/resource-workspace.test.mjs`。按改动选择检查，别为文档调整重跑无关业务。Windows symlink 权限不足要记 SKIP/NOT_RUN，不能变为 PASS；失败现场保留。缺少同版函数复杂度/覆盖率时标 NOT_MEASURED，CRAP 硬上限50、目标约10。

架构入口分发测试要求 `FF_TEST_ROOT` 是预先创建的绝对目录；未设置时应明确失败，不能静默回落系统临时目录。其他机器应把上述示例替换为自己的已授权目录。本轮只改规则/分发时按需运行 `architecture-review.test.mjs` 与受影响检查，不据此要求全套测试或 full 构建。

## 文档与打包

修改中文主手册后重新生成 HTML 并运行 guide 检查。不移动手册、docs脚本或图源以打断已有 `iterations/0.9/ui_capture.py` 路径；旧截图仍属于原冻结源码，本次 HTML 改动不能继承旧视觉验收。

先提交并核对待发行源码。以下两种路径均从打包目录根运行，选一种即可。

- **干净 Git 工作树**（含链接 worktree）先用 `git status --short` 及 `git rev-parse HEAD` 确认输入，再运行 `python -X utf8 tools/installer/pack-release.py`。默认按该工作树的 HEAD 核对。
- **无 .git 的干净导出**用原仓库的 `git rev-parse HEAD` 取得待导出的完整提交号，若导出其他修订则取对应提交号。在导出目录运行 `python -X utf8 tools/installer/pack-release.py --repo "<原仓库绝对路径>" --commit <导出时的完整提交号>`，将占位符换为实际值。固定导出时的版本，避免原仓库后来移动 HEAD。

核对输出的 `Release input`。打包器对照指定 Git 提交检查发行范围内的文件集合和原始字节，缺失、多出或变化都须先解决。核对通过后生成 `MANIFEST.json`、`forgeflow-payload.tgz`、`forgeflow-payload.sha256`。单独运行 `node tools/installer/update-manifest.mjs` 只用于无 .git 的临时测试副本，Git 工作树会拒绝此用法。正式冻结统一走打包器。

按上文准备源码外的 `FF_TEST_ROOT`。接着运行 `python -B -X utf8 tools/workflow/repo_checks.py release`，核对源码清单、真实 tar、校验和与安装后的包边界。`python -X utf8 tools/test_validate_package.py .` 可在同一冻结副本运行结构与完整性的反例回归。清单生成及校验排除 `.git`、`.githooks`、`.github` 等维护路径。钩子和 Actions 配置随源码维护，用户项目安装包中没有这两类目录。

新包核对版本、发行清单中的技能、全部 manifest 文件、tar 条目、校验和、相对链接和实际安装入口。full 需要下载固定依赖，发版前按下文单独验证。主分支合并、版本发布和生产操作各需相应授权。

0.9.2-goal.1 暴露了实际的提交前打包缺陷：工作区 CRLF 字节进入 manifest，但 Git 按 `.gitattributes` 提交为 LF，检出后完整性失效。0.9.2-goal.2 在保留原候选与回执后用 `write_bytes` 修正预期文本字节并重新冻结。在 Git 工作树排查换行差异时，对清单文件比较 `git hash-object --path=<相对路径> <文件>` 与 `git hash-object --no-filters <文件>`，必须一致；再生成并复核 manifest/payload，不能把换行警告当无害。已有 `-text` 原始证据保持原字节，不批量归一化历史记录，也不通过改属性隐藏差异。

## 维护文档时

用户说明放 docs/user，开发约定放 docs/maintainers，旧实验/说明/非冻结报告放 docs/archive。版本迭代与哈希绑定原始证据保留既有位置，别批量按扩展名搬迁。只保留一个历史目录页和根导航；搬迁修链接并记录来源，不新增重复状态库。原路径映射见 [relocations.json](../archive/relocations.json)，原始字节也可按基线 Git 提交追溯。


## 双宿主安装器维护

0.9.3 的显式共存参数、schema 1/2 迁移、删端/回滚边界见 [双宿主计划](../../planning/DUAL-HOST-PLAN.md) 和 [安装说明](../user/install.md)。状态解释收敛到 `tools/installer/state.mjs`，共享运行时安装 `runtime.mjs`、`state.mjs`、`files.mjs` 与生成的 doctor/launcher；不要把两端各写一份独立状态。单端 JSON 输出继续保留 `host`，双端只用 `hosts`。

构建前的预检不能替代提交前预检。独立反例已证明构建期间的用户改动会形成覆盖窗口；提交前重核状态、全体托管文件与当前共享 release，备份/写入阶段再核字节，失败保留诊断。恢复先核对备份旧状态或已提交的 after 状态，不仅凭 transaction 是否相等判断。

默认 installer 回归包括 `tools/installer/tests/*test.mjs`。真实 Windows 分发包验证单独运行 `tools/installer/tests/native-windows.mjs <已核对旧源码> <新的自有_verification目录>`；它明确执行 full 构建并下载锁定依赖，不作为普通单元测试隐式触发。所有目录、缓存和临时文件应位于获准的项目内。并发 doctor 的假 CLI 反例只证明检查逻辑，不算真实 full 或模型调用。

## 0.9.4 试点候选回归
本轮计划与17项对照见 planning/TRIAL-FIXES-20261020.md；从目标项目调用源码 launcher 时，测试 fixture 的工作目录必须显式设为该项目。trial.test.mjs 验证 v2 与保留的 v1 边界；原生测试目录通过 FF_TEST_ROOT 指定 E 盘，避免产生 C 盘构建/测试产物。当时只在干净导出中打包和运行安装器回归，当前打包路径见上文，不能将 .build/.bootstrap 或 Git 元数据装入 payload。

## 0.9.6 需求闭环维护

[INTENT-LOOP.md](INTENT-LOOP.md)是需求闭环的维护源，十个接线技能内的 references/intent-loop.md 为独立安装同源副本；[USE-FEEDBACK.md](USE-FEEDBACK.md)同步到 Deliver/Handoff/Retro 及可独立收尾的 Diagnose/TDD/Research/三个Writing技能；十个闭环技能同时在契约内获得最短规则。修改只在维护源定义后同步，安装包内不依赖跨技能路径。`python -X utf8 tools/workflow/test_intent_contract.py` 检查副本、引用和合成关系结构，仅属静态格式检查，不是模型行为测试。新增合成场景与真实宿主验证边界见[本轮记录](../../iterations/0.9.6-intent.1/README.md)。

## 元能力的独立演进原则

用户2026-10-30明确：元能力抽象为独立skill，允许单个版本迭代。流程skill只按需引用，不复制元能力正文。ff-diagram先实行独立0.1.0版本、变更记录、测试与本地参考；本轮不重构其他19技能。

版本登记是内容版本契约，不冒充升级能力。全包安装器要求完整清单，事务把缺失受管文件视为删除，且各SKILL追加全包绑定；不得仅过滤payload模拟单项升级。新增update-skill v1复用原事务，保留未选受管文件，只允许已安装ff-diagram独立更新并记录pin；不改原runtime/version/sourceHash，不新增第二所有权表。旧库存首次新增仍需完整迁移。参见[命令与边界](../user/update-skill.md)，独立目录复制验证只能证明自包含，不代替更新/回滚测试。

## 四层规则的加载证据边界

安装器在各宿主每个 `SKILL.md` 的项目绑定后附自包含四层短规则。Codex 的路径是 `.agents/skills/<技能>/SKILL.md`：技能被激活并读取正文时不再依赖按需读取 `references/intent-loop.md` 才看到四层；这不是全局 AGENTS 注入，也不保证未激活技能的会话已加载。独立技能更新复用同一安装绑定。

DSH 插件经 `systemPrompt.section` 注册短锚点，宿主服务缺失或 `anchor:false` 时不注册。L3 只针对重大取舍，允许有理由的 N/A；低风险小任务不强造候选，目标已确认且无实质变化不重复确认。插件注册测试不能证明宿主把提示段传给模型。

验证分开报告：`four-layer-loading.test.mjs` 是分发静态合同；真实 skills-only 安装检查只证明路径与字节；`dsh-plugin/tests/plugin.test.mjs` 是模拟宿主注册；真实 Codex/DSH 会话须另留宿主版本、实际激活入口、读取路径与原始输出，登录/宿主不可用写 BLOCKED/NOT_RUN，不由前述测试推导已加载或行为保证。源码修改后须在维护者统一冻结的新包上复跑安装检查，不能把旧 payload 配新安装器的诊断当发布包验收。

## Docker 条件契约维护

[DOCKER-RESOURCES.md](DOCKER-RESOURCES.md) 为维护源，ff-implement 与 ff-tdd 的本地 references/docker-resources.md 是独立安装同源副本。修改后同步两份，并运行 `node --test tools/installer/tests/docker-resources.test.mjs`。它只检查规则/分发，不启动 Docker，也不验证模型行为；真实验收按契约分别记证。

## 0.10 目标状态查询

`status --goal <checkpoint> --current-goal <revision>` 是唯一允许 skills-only 安装运行的只读 CLI 分支。安装状态/启动绑定/release 完整性仍校验；其他命令继续要求 full。该路径不创建 local-home、不构建CLI、不执行项目脚本，仅调用固定包内恢复校验器读取已有证据。临时执行环境变量不允许注入Node/Python模块；无法运行恢复检查则不显示已验证。新进度字段与更新约定见[goal-progress.md](goal-progress.md)。
