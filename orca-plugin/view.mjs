const escapeText = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const line = s => '<p>' + escapeText(s) + '</p>'
const detail = (title, body, cls = '') => '<details class="' + cls + '"><summary>' + escapeText(title) + '</summary>' + body + '</details>'
const hint = s => '<small>' + escapeText(s) + '</small>'

export function parseBoard(text) {
  try {
    const b = JSON.parse(text)
    if (b?.format !== 'ff-board-v1') return {error:'这不是 FF 快照，请切回 Source 查看原文。'}
    for (const key of ['requirements','modules','acceptance','sources']) b[key] ??= []
    b.architecture ??= {kind:'none',items:[]}
    b.tasks ??= {}
    b.tasks.items ??= []
    b.tasks.progress ??= {done:null,total:null}
    const a = b.architecture, g = a.graph, p = b.tasks.progress
    if (![a.items,b.tasks.items,b.acceptance,b.requirements,b.modules,b.sources].every(Array.isArray) ||
        !['graph','documents','none'].includes(a.kind) ||
        !(p.done === null && p.total === null || Number.isSafeInteger(p.done) && Number.isSafeInteger(p.total) &&
          p.done >= 0 && p.total >= p.done)) throw Error()
    if (a.kind === 'graph' || g) {
      if (!g || typeof g.goal !== 'string' || ![g.nodes,g.path,g.gaps].every(Array.isArray) ||
          !g.path.every(id => g.nodes.some(n => n.id === id)) ||
          ![...g.nodes,...g.gaps].every(x => typeof x.label === 'string' && typeof x.required === 'boolean')) throw Error()
    }
    return {board:b}
  } catch { return {error:'无法解析看板，请在 Source 核对 JSON 和 FF 格式。'} }
}

const section = (title, html) => html ? '<h2>' + escapeText(title) + '</h2>' + html : ''
const location = (name, ref) => ref ? hint(name + ' · ' + ref) : ''
const item = x => line(x.title || x.label || ('未提供标题 · '+(x.id || '编号未知'))) + hint(x.ref || '未提供来源位置')
const acceptanceItem = x => item(x) + (location('结果', x.result_ref) || hint('未提供结果位置')) +
  (x.evidence_refs || []).map(ref => location('证据', ref)).join('')

function evidence(b) {
  const task = x => item(x) + (x.progress_ref !== x.ref ? location('进度', x.progress_ref) : '') +
    b.acceptance.filter(y => y.id && x.acceptance_ids?.includes(y.id))
      .map(y => location('关联验收', y.title || y.ref || y.id)).join('')
  const a = b.architecture
  return detail('查看判断依据',
    hint('以下是快照中的引用，未读取原件。') +
    location('目标版本', b.intent?.source_revision) + location('目标依据', b.intent?.baseline_ref) +
    section('原要求', b.requirements.map(item).join('')) +
    section('验收条目', b.acceptance.map(acceptanceItem).join('')) +
    section('任务与进度', location('统计来源', b.tasks.progress.source) +
      (b.tasks.progress.reason ? hint(b.tasks.progress.reason) : '') + b.tasks.items.map(task).join('')) +
    section('资料来源', (a.note ? line(a.note) : '') + a.items.map(item).join('') +
      b.sources.filter(ref => !a.items.some(x => x.ref === ref)).map(hint).join('')))
}

const pages = ['项目概览','需求跟踪','开发过程','架构视图','质量验收']
const list = value => Array.isArray(value) ? value : []
const linked = (x,key,id) => !!id && list(x[key]).includes(id)
const named = x => x.label || x.title || x.id || x.ref
const unique = (rows,id) => id && rows.filter(x => x.id === id).length === 1

function choices(b) {
  const graph = b.architecture.graph
  const options = [{name:graph?.goal || '全部功能',caption:'全部功能'}]
  for (const req of b.requirements) {
    if (!unique(b.requirements, req.id)) continue
    const nodes = list(graph?.nodes).filter(n => linked(n,'requirement_ids',req.id))
    options.push({name:named(req),req})
    for (const node of nodes) {
      const matches = b.modules.filter(m => m.ref && m.ref === node.ref && linked(m,'requirement_ids',req.id))
      options.push({name:named(req)+' › '+node.label,caption:b.requirements.length===1 ? node.label : null,req,node,mod:matches.length === 1 ? matches[0] : null})
    }
    for (const mod of b.modules.filter(m => linked(m,'requirement_ids',req.id) && !nodes.some(n => n.ref === m.ref))) {
      options.push({name:named(req)+' › '+named(mod),req,mod})
    }
  }
  for (const node of list(graph?.nodes)) if (!options.some(o => o.node === node)) options.push({name:node.label,node})
  return options
}

function scopeBoard(b, {req,node,mod}) {
  if (!req && !node) return b
  const graph = b.architecture.graph
  const belongs = x => linked(x,'requirement_ids',req?.id) &&
    (!(node || mod) || (unique(b.modules,mod?.id) && linked(x,'module_ids',mod.id)))
  const nodes = list(graph?.nodes).filter(n => node ? n === node : !mod && linked(n,'requirement_ids',req?.id))
  const refs = nodes.map(n => n.ref).filter(Boolean)
  return {...b, requirements:req ? [req] : [], modules:mod ? [mod] : node ? [] : b.modules.filter(belongs),
    tasks:{...b.tasks,items:b.tasks.items.filter(belongs)}, acceptance:b.acceptance.filter(belongs),
    architecture:{...b.architecture,graph:graph && {...graph,goal:node?.label || named(mod || req),
      path:graph.path.filter(id => nodes.some(n => n.id === id)),nodes,
      gaps:graph.gaps.filter(g => refs.includes(g.ref) && graph.nodes.filter(n => n.ref === g.ref).length === 1)}}}
}

// Re-check optional links on display, including snapshots opened as standalone documents.
function history(b) {
  const r = b.records
  const none = {events:[],last:null}
  if (!r?.sourceRevision || r.sourceRevision !== b.intent?.source_revision || !Array.isArray(r.rows)) return none
  const events = []
  for (const row of r.rows) {
    const a = b.acceptance.find(x => x.id === row?.acceptanceId && x.result_ref === row.ref)
    if (!a || !row.ref || !unique(b.acceptance,a.id) || !unique(b.requirements,row.requirementId) ||
        !linked(a,'requirement_ids',row.requirementId)) continue
    const xs = list(row.observations).filter(x => x && linked(a,'evidence_refs',x.ref) &&
      [x.id,x.summary,x.scope,x.sourceRevision,x.goalRevision,x.ref].every(t => typeof t === 'string' && t.trim()))
    // Earlier snapshots collapsed absent and unprintable reasons to null.
    const same = x => !Object.hasOwn(x,'invalidatedBy') && unique(xs,x.id) && x.sourceRevision === r.sourceRevision && x.goalRevision === r.goalRevision
    const paired = x => same(x) && xs.some(y => same(y) && y.result === 'PASS' && row.recorded === 'PASS' &&
      y.retests === x.id && y.change && y.scope === x.scope &&
      y.goalRevision === x.goalRevision)
    for (const x of xs) {
      const failed = x.result === 'FAIL'
      const resolved = failed && paired(x)
      const conflict = same(x) && !resolved && ((failed && row.recorded === 'PASS') || (x.result === 'PASS' && row.recorded === 'FAIL') ||
        xs.some(y => same(y) && y.scope === x.scope && y.result === 'FAIL' && !paired(y) && x.result === 'PASS'))
      const state = x.invalidatedBy != null ? '已失效 · '+(typeof x.invalidatedBy === 'string' && x.invalidatedBy.trim() || '原因无法显示') : resolved ? '原失败 · 所列条件已有复验' :
        conflict ? '记录冲突，待核对' : !same(x) ? '旧记录 · 当前适用性未知' :
        ({PASS:row.recorded === 'PASS' ? '同版通过记录 · 仅限此条件' : '通过记录 · 有效性未知',
          FAIL:'失败记录',PLAN:'方案',CHANGE:'改动记录',QUESTION:'询问 · 目标未变',DECISION:'决定记录',GAP:'尚待验证'})[x.result] || '未核实'
      events.push({...x,state,priority:x.invalidatedBy || resolved ? 5 : conflict || (same(x) && failed) ? 0 :
        same(x) && x.result === 'GAP' ? 1 : same(x) ? (x.result === 'PASS' ? 2 : 3) : 4, current:same(x),test:a.id,resultRef:a.result_ref})
    }
    if (['PASS','FAIL'].includes(row.recorded) && !xs.some(x => x.result === row.recorded))
      events.push({summary:named(a)+' · '+row.recorded,state:'原验收记录 · 当前适用性未知',ref:row.ref,priority:3,test:a.id})
  }
  const last = r.last
  return {events,last:last?.ref && unique(b.tasks.items,last.id) ? last : null}
}

const describe = x => x.state+' · '+x.summary+(x.scope ? '（'+x.scope+'）' : '')+
  (x.result && (!x.current || x.state.includes('冲突')) ? ' · 原记录 '+x.result : '')
const checkOriginal = '先查原结果，勿重复提交或执行。'
const sameOperation = (x,previous) => previous && x?.actionId === previous.id
function eventCard(x,previous) {
  const next = sameOperation(x,previous) ? checkOriginal :
    !x.current || !x.nextStep || x.state.includes('冲突') ? null :
    previous ? '仅限能隔离且不影响原操作的验证，关联不明先核实。'+x.nextStep : x.nextStep
  return detail(describe(x),[x.change,x.reason,x.impact,next].filter(Boolean).map(line).join('') +
    location('验收',x.test)+location('结果位置',x.resultRef)+location('操作',x.actionId)+location('观察',x.at || '时间未知')+
    location('来源版本',x.sourceRevision)+location('目标版本',x.goalRevision)+location('复验对应',x.retests)+
    location('记录',x.id)+location('依据',x.ref),x.priority < 2 ? 'warn' : '')
}

function diagram(b, graph) {
  const nodes = b.architecture.graph?.nodes || []
  const edges = list(graph?.edges)
  return hint('图中关系来自设计资料。运行效果请对照质量验收。') +
    (nodes.map(n => {
      const relations = edges.filter(e => e.from === n.id || e.to === n.id).map(e => {
        const name = id => graph.nodes.find(x => x.id === id)?.label || '未知节点'
        return line(name(e.from)+(e.kind === 'dependency' ? ' 依赖 ' : ' → ')+name(e.to))+hint(e.label)
      }).join('')
      const gaps = b.architecture.graph.gaps.filter(g => n.ref && g.ref === n.ref)
      return detail(n.label+' · '+(gaps.length ? '有待核实项' : '运行未确认'),
        line('设计职责 · '+n.stage+' / '+n.label)+hint(n.ref)+hint('未提供已核实的实现位置。')+relations+gaps.map(item).join(''))
    }).join('') || b.modules.map(m => detail(named(m),item(m)+hint('未提供依赖关系'))).join('') ||
      b.architecture.items.map(item).join('') || line('没有关联架构，请核对模块引用。'))
}

function dashboard(board, state, full) {
  const options = choices(board)
  const selected = options[state.pick] || options[0]
  const b = scopeBoard(board,selected)
  const page = state.page || 0
  const nav = '<nav aria-label="查看同一功能">'+pages.map((t,i) =>
    '<button data-page="'+i+'" aria-pressed="'+(page===i)+'">'+t+'</button>').join('')+'</nav>'
  const chooser = options.length > 1 ? '<label>功能与步骤<select>'+options.map((x,i) =>
    '<option value="'+i+'"'+(x===selected?' selected':'')+'>'+escapeText(x.caption || x.name)+'</option>').join('')+'</select></label>' : ''
  let events = [], last = null
  try { ({events,last} = history(b)) } catch { /* Keep the original board usable. */ }
  const lead = events.slice().sort((x,y)=>x.priority-y.priority)[0]
  const pending = events.find(x => x.current && x.question && x.result === 'DECISION')
  const query = '目标查询 '+(b.records?.queriedAt || '时间未知')
  const receiptNote = '上次查询已核对操作回执，当前回执待核实'
  const actionState = {BLOCKED:'受阻',PAUSED:'已暂停',VERIFIED:receiptNote,NEEDS_VERIFICATION:'执行结果待核实',NOT_STARTED:'尚未开始'}
  const uncertain = last && (last.running || last.status === 'NEEDS_VERIFICATION')
  const previous = uncertain ? last : null
  const actionTitle = last && (last.revision === b.records.goalRevision ? '上次动作' : '旧目标动作')+' · '+last.title+' #'+last.id
  const actionText = last && [
    actionTitle, '原目标 '+(last.revision || '未知')+' · 观察 '+(last.at || '时间未知'),
    query+' · '+(actionState[last.status] || '状态未知')+' · '+last.ref,
    last.running && '上次记录为运行中，当前状态未知。',
    last.blocker, uncertain && '原操作是否生效尚未确认。'+checkOriginal
  ].filter(Boolean)
  const action = last ? line(actionTitle)+actionText.slice(1).map(hint).join('') : ''
  const records = events.map(x=>eventCard(x,previous)).join('')
  const focus = lead ? '<section class="focus">'+eventCard(lead,previous)+
    (lead.current && lead.impact ? line(lead.impact) : '')+'</section>' : ''
  const gap = b.architecture.graph?.gaps.find(x => x.required)
  const goal = selected.name === '全部功能' ?
    (b.requirements.length === 1 && named(b.requirements[0])) ||
    (b.architecture.takeover?.observed?.length === 1 && b.architecture.takeover.observed[0].title) || '全部功能' : selected.name
  const globalGaps = list(board.architecture.graph?.gaps)
  const attention = globalGaps.filter(g => g.required)
  const flags = (page || selected !== options[0]) && attention.length ?
    detail('项目仍待核实 · '+attention.map(g=>g.label).join('、'),attention.map(item).join(''),'warn') : ''
  const observed = gap?.label || '缺少对应操作与结果，实际效果未知'
  const quoteFor = x => [goal,x ? describe(x) : observed, '资料截止时间未知'+(x?.at ? ' · 观察 '+x.at : ''),
    '来源版本 '+(x?.sourceRevision || b.intent?.source_revision || '未知')+' · 目标 '+(x?.goalRevision || b.records?.goalRevision || '未知'),
    '依据 '+(x?.ref || gap?.ref || selected.node?.ref || selected.mod?.ref || selected.req?.ref || b.intent?.ref || b.sources[0] || '未知')+
      (x?.id ? ' #'+x.id : '')].join('\n')
  const choicesForFeedback = lead ? [lead,...events.filter(x=>x!==lead)] : []
  if (last) {
    if (uncertain) choicesForFeedback.unshift(last)
    else choicesForFeedback.push(last)
  }
  if (!choicesForFeedback.length) choicesForFeedback.push(null)
  const picker = choicesForFeedback.length > 1 ? '<label>反馈哪条记录<select class="record">'+
    choicesForFeedback.map(x => '<option>'+escapeText(x === last ? actionTitle :
      describe(x)+' · '+(x.id || x.test)+' · '+x.ref)+'</option>').join('')+'</select></label>' : ''
  const boxes = choicesForFeedback.map((x,i) => {
    const text = last && x === last ? [goal,...actionText,'资料截止时间未知'].join('\n') :
      quoteFor(x)+(sameOperation(x,previous) ? '\n'+actionText.join('\n') : '')
    return '<textarea readonly'+(i ? ' hidden' : '')+' aria-label="反馈文字">'+escapeText(text)+'</textarea>'
  }).join('')
  const feedback = detail('反馈偏差',picker+hint('选中文字复制到原对话，自行补充并发送。询问只解释，纠错先查原件，明确改目标后才按授权更新相关计划和验收。')+
    boxes+'<button data-copy>选中文字</button>')
  const tasks = b.tasks.items.map(x => {
    const source = b.records?.sourceRevision && b.records.sourceRevision === b.intent?.source_revision &&
      list(b.records.tasks).find(t => t?.id === x.id && t.ref === x.progress_ref &&
        unique(b.requirements,t.requirementId) && linked(x,'requirement_ids',t.requirementId))
    const checked = source?.progress === 'done' ? hint('原任务已勾选，业务效果另查验收。') : ''
    const receipt = source?.receipt?.ref ? location(receiptNote,query+' · 检查点 '+(source.receipt.at || '时间未知')+' · '+source.receipt.ref) : ''
    return item(x)+checked+receipt+location('进度',x.progress_ref)+location('验收编号',list(x.acceptance_ids).join('、'))
  }).join('')
  const tests = b.acceptance.map(acceptanceItem).join('')
  const title = '<h1>'+escapeText(goal)+'</h1>'
  const noRecord = hint('没有明确关联的记录。请核对步骤、验收引用与对应版本。')
  const views = [
    () => content(b,{focus,action,pending,lead,records,scoped:selected!==options[0],
      previous,
      partial:(uncertain && events.find(x=>x.current && x.retests && x.test===lead?.test && x.state.startsWith('同版通过'))) ||
        events.find(x=>x.state.startsWith('同版通过') && x!==lead)}),
    () => section('原要求',b.requirements.map(item).join('') || noRecord)+section('有关任务',tasks)+section('对应验收',tests)+records,
    () => action+section('变化与原因 · 按原件并列',records || noRecord)+section('任务依据',tasks),
    () => diagram(b,board.architecture.graph),
    () => hint('记录不代表用户接受或发布许可。')+(records || noRecord)+section('验收与证据',tests)+
      section('仍需核对',list(b.architecture.graph?.gaps).filter(x=>x.required).map(item).join(''))
  ]
  const concern = [2,3].includes(page) && lead?.priority < 2 ? focus : ''
  const extra = page === 1 ? section('非必需项',globalGaps.filter(g=>!g.required).map(item).join('')) : ''
  return chooser+nav+(full ? location('来源版本',board.intent?.source_revision) : '')+
    (page ? title : '')+flags+concern+views[page]()+extra+feedback
}

function content(b,{focus,action,pending,lead,records,scoped,partial,previous}) {
  const a = b.architecture, g = a.graph, p = b.tasks.progress
  const gaps = g?.gaps || []
  const must = gaps.filter(x => x.required)
  const extra = gaps.filter(x => !x.required)
  const observed = a.takeover?.observed || []
  const progress = p.total === null ? '任务进度未知' : p.total === 0 ? '暂无可统计任务，进度未知' :
    '已勾选 ' + p.done + ' 项任务，共 ' + p.total + ' 项'
  const acceptance = b.acceptance.length ? '本份资料列出 ' + b.acceptance.length + ' 项验收，结果需查原件' :
    '本份资料未提供验收条目，结果未知'
  const goal = g?.goal || (a.takeover?.target?.length === 1 && a.takeover.target[0].title)
  const heading = (scoped && b.modules.length === 1 && !g && named(b.modules[0])) || goal || (b.requirements.length===1 && named(b.requirements[0])) || (observed.length === 1 && observed[0].title) || '目标尚待核对'
  const summary = (!goal && observed.length === 1 ? hint('现状文档 · 目标待核对') : '') +
    '<h1>' + escapeText(heading) + '</h1>' +
    '<strong>' + (must.length ? '还有 ' + must.length + ' 处待核实，尚不能确认整条流程可用' :
      '仅凭这份资料，还不能确认实际使用效果') + '</strong>'

  const steps = (g?.path || []).map(id => g.nodes.find(x => x.id === id))
  const related = (node, gap) => node.ref && node.ref === gap.ref && g.nodes.filter(n=>n.ref===node.ref).length===1
  function step(node) {
    const missing = must.filter(x => related(node, x))
    const requirements = b.requirements.filter(x => x.id && node.requirement_ids?.includes(x.id))
    const exact = b.modules.filter(x => x.ref && x.ref === node.ref &&
      requirements.some(r=>linked(x,'requirement_ids',r.id)))
    const modules = exact.length === 1 ? exact : []
    const tests = b.acceptance.filter(x => modules.some(m => linked(x,'module_ids',m.id)) &&
      requirements.some(r=>linked(x,'requirement_ids',r.id)))
    return detail(node.label,
      (missing.map(x => line(x.label)).join('') || hint('这是设计步骤，实际效果需核实。')) +
      hint(node.ref) + section('原要求', requirements.map(item).join('')) +
      section('同一模块的验收', tests.map(acceptanceItem).join('')), missing.length ? 'warn' : '')
  }
  const flow = steps.length ? section(g.design === 'proposed' ? '拟定办理步骤' : '办理步骤', '<section class="rail">' + steps.map(step).join('') + '</section>') :
    section('现状材料', (a.takeover ? observed : a.items).filter(x => x.title !== heading).map(item).join(''))
  const status = '<section class="count"><b>' + progress + '</b>' + hint(acceptance) + '</section>'
  const recent = records ? section('最近变化 · 按原件并列',records) :
    hint(action ? '最近变化 · 仅有交接记录，缺少历史对照。' : '最近变化 · 本份资料缺少历史，无法比较。')
  function stepFor(x) {
    const matches = steps.filter(n => related(n, x))
    return matches.length === 1 ? matches[0] : null
  }
  const issues = must.length ? '<section class="issues">' + section('仍待证实', must.map(x => {
    const node = stepFor(x)
    const title = node ? node.label + ' · 这一步能办完吗？' : x.label
    return detail(title, (node ? line(x.label) : '') +
      hint(x.ref || '缺少来源位置'))
  }).join('')) + '</section>' : ''
  // Display order is not a priority ranking. Cite the first required gap without guessing a decision.
  const stage = must.length && stepFor(must[0])?.stage
  const next = stage ? '先查“' + stage + '”这一步的要求，再对照实际操作记录。' :
    must.length ? '先查第一项缺口的依据，核对实际操作结果。' :
    b.acceptance.length ? '先对照原要求，查看验收结果和证据。' :
    '先查原始材料，核对目标和实际操作结果。'
  const recommendation = lead?.state.includes('冲突') ? '先核对相反记录的范围和复验引用。' :
    lead?.current && lead.nextStep || next
  let stepsToTake = line(recommendation)
  if (previous) {
    const current = lead?.current && lead.priority < 2
    const sameAction = current && sameOperation(lead,previous)
    const oldState = previous.running ? '上次记录为运行中，当前状态和结果未知。' : '结果待核实。'
    const independent = lead?.nextStep && !lead.state.includes('冲突') ? recommendation : '核对本次缺口的依据。'
    stepsToTake = line('原操作 · '+previous.title+(previous.blocker ? '（'+previous.blocker+'）' : '')) +
      line(oldState+checkOriginal)
    if (sameAction) {
      stepsToTake += hint('涉及同一动作，查清后再决定如何验证。')
    } else if (current || must.length) {
      stepsToTake += line('本次 · 能用独立样本且不影响原操作时，可单独验证。'+
        (current ? independent : next)) + hint('无法区分时先查关联，再决定下一步。')
    }
  }
  const advice = '<aside><b>建议下一步</b>' + stepsToTake +
    (pending ? line('需要你决定 · '+pending.question) : hint('是否需要你决定，现有资料未说明。')) + '</aside>'

  const historyNote = previous ? detail('上次动作与查询依据',action) : ''
  return summary + focus + (partial && partial !== lead ? hint('局部记录 · '+describe(partial)) : '') +
    (previous ? advice + historyNote + issues : action + issues + advice) +
    (flow ? detail(steps.length ? '展开业务步骤' : '查看现状材料', flow, 'journey') :
      hint('资料未列出业务步骤，暂时无法逐步核对。')) +
    (scoped ? hint('以下为项目总任务数') : '') + status + recent +
    section('非必需项', extra.map(x => detail(x.label, hint(x.ref || '未提供来源位置'))).join('')) + evidence(b)
}

export function render(data, full = false, state = {}) {
  const head = hint((data.name || 'ForgeFlow') + ' · 资料截止时间未知') +
    (data.same ? hint('仍是上次记录') : '')
  const help = full ? hint('可切回 Source 查看原文。') :
    hint('完整页 · 手动打开 .forgeflow/board.json，选择 ForgeFlow。')
  const source = data.root ? detail('当前工作区路径', line(data.root)) : ''
  const result = data.error ? data : parseBoard(data.text)
  let body
  try {
    body = result.error ? line(result.error) : dashboard(result.board,state,full)
  } catch { body = line('看板字段异常，请核对源文件。') }
  return head + body + source + help
}
