import test from 'node:test'
import assert from 'node:assert/strict'
import {render} from '../orca-plugin/view.mjs'
const b = {format:'ff-board-v1',tasks:{progress:{done:null,total:null},items:[]},
  architecture:{kind:'none',items:[]},requirements:[{id:'r',title:'重开',ref:'plan#r'}],
  modules:[],acceptance:[],sources:[]}
test('old snapshot has five views and selectable feedback without history',()=>{
  const html=render({text:JSON.stringify(b)})
  for(const title of ['项目概览','需求跟踪','开发过程','架构视图','质量验收','反馈偏差','任务进度未知','资料截止时间未知']) assert.ok(html.includes(title),title)
  assert.match(html,/<textarea readonly/)
})
test('bad extension cannot obscure old data or create a result',()=>{
  const html=render({text:JSON.stringify({...b,records:{rows:'wrong'}})})
  assert.match(html,/任务进度未知/)
  assert.doesNotMatch(html,/同版通过/)
})
function sample() {
  const observation = {ref:'test.json',sourceRevision:'s',goalRevision:'g',scope:'桌面',id:'first',result:'FAIL',summary:'重复'}
  const repair = {...observation,id:'next',result:'PASS',summary:'单条',change:'按编号核对',retests:'first'}
  return {...b,intent:{source_revision:'s'},
    acceptance:[{id:'a',ref:'plan#a',requirement_ids:['r'],result_ref:'plan#result',evidence_refs:['test.json']}],
    records:{sourceRevision:'s',goalRevision:'g',rows:[{requirementId:'r',acceptanceId:'a',ref:'plan#result',recorded:'PASS',observations:[observation,repair]}]}}
}
const show = board => render({text:JSON.stringify(board)})
test('a specific retest can explain one failure, unmatched records still conflict',()=>{
  assert.match(show(sample()),/原失败 · 所列条件已有复验/)
  for(const change of [{scope:'手机'},{change:null},{retests:'other'},{sourceRevision:'old'},{goalRevision:'old'}]){
    const board=sample()
    Object.assign(board.records.rows[0].observations[1],change)
    assert.match(show(board),/记录冲突/)
    assert.doesNotMatch(show(board),/原失败 · 所列条件已有复验/)
  }
})
test('stale, unlinked and missing records do not imply success',()=>{
  const old=sample()
  old.records.goalRevision='new'
  assert.match(show(old),/当前适用性未知/)
  assert.doesNotMatch(show(old),/同版通过/)
  for(const change of [{requirementId:'unknown'},{acceptanceId:'other'},{ref:'different'}]){
    const board=sample()
    Object.assign(board.records.rows[0],change)
    assert.doesNotMatch(show(board),/重复|单条/)
  }
  assert.match(show({format:'ff-board-v1',requirements:b.requirements}),/任务进度未知/)
})
test('record content is escaped even in feedback',()=>{
  const board=sample()
  board.records.rows[0].observations[0].summary='</textarea><img src=x>'
  assert.doesNotMatch(show(board),/<img/)
})
test('an explicit invalidation or ambiguous legacy null cannot repair a failure',()=>{
  for(const value of [null,false,{},'','x'.repeat(400),'x'.repeat(401)]){
    const board=sample()
    board.records.rows[0].observations[1].invalidatedBy=value
    const html=show(board)
    assert.doesNotMatch(html,/原失败 · 所列条件已有复验|同版通过记录/)
    assert.match(html,/原记录 PASS/)
    assert.match(html,/记录冲突/)
  }
})
test('handoff with no observations carries original action and historical query only',()=>{
  const board=sample()
  board.tasks={...b.tasks,items:[{id:'T',title:'确认',requirement_ids:['r']}]}
  board.records.rows=[]
  board.records.last={id:'T',title:'确认',revision:'old',status:'VERIFIED',running:true,ref:'checkpoint.json'}
  const quote=show(board).match(/<textarea[^>]*>([^<]*)/)[1]
  for(const s of ['#T','原目标 old','观察 时间未知','目标查询 时间未知','当前回执待核实','勿重复提交','checkpoint.json']) assert.ok(quote.includes(s),s)
  board.records.last.id='other'
  assert.doesNotMatch(show(board),/checkpoint.json/)
})
test('progress keeps a pending verification separate from a previous uncertain operation',()=>{
  const board=sample()
  board.tasks={...b.tasks,items:[{id:'X',title:'制卡',requirement_ids:['r']}]}
  board.records.last={id:'X',title:'制卡',revision:'prior',status:'BLOCKED',running:true,ref:'checkpoint.json'}
  const gap={...board.records.rows[0].observations[0],result:'GAP',summary:'新终端未验',nextStep:'核对新终端读卡次数'}
  board.records.rows[0].observations=[gap]
  const advice=()=>show(board).match(/<aside>.*?<\/aside>/s)[0]
  assert.match(advice(),/核对新终端读卡次数/)
  assert.match(advice(),/不影响原操作/)
  assert.match(advice(),/勿重复/)
  gap.actionId='X'
  assert.doesNotMatch(advice(),/单独验证/)
  assert.match(advice(),/先查/)
  board.records.last={...board.records.last,running:false,status:'VERIFIED'}
  assert.doesNotMatch(advice(),/勿重复/)
  delete board.records.last
  assert.match(advice(),/核对新终端读卡次数/)
  assert.doesNotMatch(advice(),/原操作/)
})
test('unknown side effects suppress checkpoint and same-action instructions on every page',()=>{
  const board=sample()
  board.tasks={...b.tasks,items:[{id:'X',title:'预约',requirement_ids:['r']}]}
  board.records.last={id:'X',title:'预约',revision:'prior',status:'NEEDS_VERIFICATION',ref:'checkpoint.json',nextStep:'按旧编号再预约'}
  board.records.rows[0].recorded='unknown'
  board.records.rows[0].observations=[{...board.records.rows[0].observations[0],result:'GAP',actionId:'X',nextStep:'再次确认席位'}]
  for(const full of [false,true]) for(const pick of [0,1]) for(let page=0;page<5;page++){
    const html=render({text:JSON.stringify(board)},full,{page,pick})
    assert.doesNotMatch(html,/按旧编号再预约|再次确认席位/)
    assert.equal((html.match(/<textarea/g)||[]).length,2)
    for(const [,quote] of html.matchAll(/<textarea[^>]*>(.*?)<\/textarea>/gs)){
      assert.match(quote,/#X.*checkpoint.json.*先查原结果.*勿重复/s)
    }
    assert.match(html,/先查原结果/)
  }
})
