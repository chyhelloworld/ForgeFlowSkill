import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { renderArchitectureHtml } from '../render-architecture.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const clientFile = path.join(here, '..', 'client.js');

function loadPlugin(requireFn) {
  let plugin = null;
  globalThis.window = {
    __ModuleLoader__: {
      load: (definition) => {
        assert.equal(definition.id, '@local/forgeflow-dsh');
        plugin = definition.factory(requireFn);
      },
    },
  };
  return import(pathToFileURL(clientFile).href + '?case=' + Math.random().toString(36).slice(2)).then(() => plugin);
}

const fakeReact = {
  createElement: (type, props) => ({ type, props }),
};

test('client half registers the sidebar entry and main panel', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin = await loadPlugin(() => fakeReact);
  assert.deepEqual(plugin.inject, ['slots', 'sessions', 'workspaces', 'remote', 'remote.workspaceFiles']);
  const registered = [];
  const ctx = {
    slots: {
      inject: (name, callback) => { registered.push({ name, value: callback() }); },
      register: (definition) => definition,
    },
  };
  plugin.apply(ctx);
  assert.equal(registered.length, 2);
  assert.equal(registered[0].name, 'sidebar.panellist');
  assert.equal(registered[0].value.id, 'ff-board');
  assert.equal(registered[0].value.label(), 'ForgeFlow 看板');
  assert.equal(registered[1].name, 'main');
  assert.equal(registered[1].value.key, 'ff-board');
});

test('apply skips entries that a previous apply already registered', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin = await loadPlugin(() => fakeReact);
  const existing = {
    'sidebar.panellist': [{ options: { id: 'ff-board' } }],
    main: [{ options: { key: 'ff-board' } }],
  };
  const registered = [];
  const ctx = {
    slots: {
      entries: (name) => existing[name] || [],
      inject: (name, callback) => { registered.push({ name, value: callback() }); },
      register: (definition) => definition,
    },
  };
  plugin.apply(ctx);
  assert.deepEqual(registered, [
    { name: 'sidebar.panellist', value: undefined },
    { name: 'main', value: undefined },
  ]);
});

test('apply registers when the slot reports unrelated entries', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin = await loadPlugin(() => fakeReact);
  const registered = [];
  const ctx = {
    slots: {
      entries: () => [{ options: { id: 'plugins', key: 'plugins' } }],
      inject: (name, callback) => { registered.push({ name, value: callback() }); },
      register: (definition) => definition,
    },
  };
  plugin.apply(ctx);
  assert.equal(registered.length, 2);
  assert.equal(registered[0].value.id, 'ff-board');
  assert.equal(registered[1].value.key, 'ff-board');
});

test('apply keeps boot alive when slot registration throws', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin = await loadPlugin(() => fakeReact);
  assert.doesNotThrow(() => plugin.apply({ slots: { inject: () => { throw new Error('slot missing'); } } }));
});

const sampleBoard = () => ({
  format: 'ff-board-v1',
  sources: ['source/planning/intent-view-links.json'],
  intent: { ref: 'source/planning/intent-view-links.json' },
  requirements: [{ id: 'R-1', title: '需求一', ref: 'source/planning/x.md#R-1', parent_ids: [] }],
  architecture: { items: [{ title: '架构', ref: 'source/docs/x.md', exists: true }] },
  modules: [{ id: 'M-1', title: '模块一', ref: 'source/skills/ff-x/SKILL.md', requirement_ids: ['R-1'] }],
  tasks: { items: [], progress: { source: null, done: null, total: null, changes: [], reason: '未启用 OpenSpec' } },
  acceptance: [],
});

function fakeContext(read) {
  const active = { id: 's1', cwd: 'E:/ws/a', retainedBy: { mainView: 1 }, updatedAt: 2 };
  const workspaces = {
    items: [
      { workspaceId: 'w1', path: 'E:/ws/a', title: 'A', sessionIds: ['s1'] },
      { workspaceId: 'w2', path: 'E:/ws/b', title: 'B', sessionIds: [] },
    ],
  };
  return {
    get(name) {
      if (name === 'sessions') return { list: { getSnapshot: () => ({ byId: { s1: active } }) } };
      if (name === 'workspaces') return { list: { getSnapshot: () => workspaces } };
      if (name === 'remote') return { workspaceFiles: { read: read || (async () => ({ ok: true, value: { text: JSON.stringify(sampleBoard()) } })) } };
      return null;
    },
  };
}

test('validateBoard rejects structurally corrupt snapshots', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin = await loadPlugin(() => fakeReact);
  assert.equal(plugin.__test.validateBoard(sampleBoard()), null);
  const badSources = sampleBoard();
  badSources.sources = 'x';
  assert.match(plugin.__test.validateBoard(badSources), /sources/);
  const badItems = sampleBoard();
  badItems.requirements = [null];
  assert.match(plugin.__test.validateBoard(badItems), /requirements/);
  const badProgress = sampleBoard();
  badProgress.tasks.progress.total = '1';
  assert.match(plugin.__test.validateBoard(badProgress), /done\/total/);
  const impossible = sampleBoard();
  impossible.tasks.progress = { source: 'openspec/changes', done: 3, total: 2, changes: ['x'], reason: null };
  assert.match(plugin.__test.validateBoard(impossible), /0\.\.total/);
  const empty = sampleBoard();
  empty.tasks.progress = { source: 'openspec/changes', done: 0, total: 0, changes: [], reason: '没有勾选项' };
  assert.equal(plugin.__test.validateBoard(empty), null);
});

test('scopeFor does not lend another workspace session', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin = await loadPlugin(() => fakeReact);
  const scope = plugin.__test.scopeFor(fakeContext(), 'w2');
  assert.equal(scope.workspace.workspaceId, 'w2');
  assert.equal(scope.sessionId, null);
});

test('loadBoard reads the snapshot and reports envelope failures', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin = await loadPlugin(() => fakeReact);
  const ready = await plugin.__test.loadBoard(fakeContext(), 'w1');
  assert.equal(ready.status, 'ready');
  assert.equal(ready.board.requirements[0].id, 'R-1');
  const denied = await plugin.__test.loadBoard(fakeContext(async () => ({ ok: false, error: { message: 'not found' } })), 'w1');
  assert.equal(denied.status, 'no-snapshot');
  const absent = await plugin.__test.loadBoard(fakeContext(async () => ({ ok: false, error: { message: 'no entry at "E:/ws/a/.forgeflow/board.json"' } })), 'w1');
  assert.equal(absent.status, 'no-snapshot');
  const corrupt = sampleBoard();
  corrupt.sources = 'x';
  const bad = await plugin.__test.loadBoard(fakeContext(async () => ({ ok: true, value: { text: JSON.stringify(corrupt) } })), 'w1');
  assert.equal(bad.status, 'bad-format');
  const noSession = await plugin.__test.loadBoard(fakeContext(), 'w2');
  assert.equal(noSession.status, 'no-session');
});

test('apply keeps boot alive when a deferred registration throws', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin = await loadPlugin(() => fakeReact);
  const ctx = {
    slots: {
      inject: (name, callback) => { callback(); },
      register: () => { throw new Error('register failed'); },
    },
  };
  assert.doesNotThrow(() => plugin.apply(ctx));
});

test('client half degrades to an empty plugin when React is missing', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin = await loadPlugin(() => { throw new Error('react missing'); });
  assert.deepEqual(plugin.inject, []);
  assert.equal(typeof plugin.apply, 'function');
  plugin.apply({});
});

function graphExport() {
  const b = sampleBoard();
  b.architecture = {kind:'graph',items:[],graph:{goal:'Example',goal_id:'R-1',source_revision:'r1',design:'proposed',nodes:[{id:'a',label:'Example node',stage:'Main',ref:'docs/a.md#a',required:true,requirement_ids:['R-1']}],edges:[],path:['a'],gaps:[{label:'Implementation unknown',required:true,ref:'docs/a.md#g'}]}};
  return renderArchitectureHtml(b);
}

test('HTML export works without board.json and reads only the selected workspace', async (t) => {
  t.after(() => { delete globalThis.window; });
  const calls=[];
  const plugin=await loadPlugin(()=>fakeReact);
  const state=await plugin.__test.loadPanel(fakeContext(async (sid,file)=>{
    calls.push([sid,file]);
    if(file.endsWith('/board.json')) throw new Error('ENOENT');
    return {ok:true,value:{text:graphExport()}};
  }),'w1');
  assert.equal(state.status,'no-snapshot');
  assert.equal(state.diagram.status,'ready');
  assert.deepEqual(calls,[['s1','E:/ws/a/.forgeflow/board.json'],['s1','E:/ws/a/.forgeflow/architecture-board.html']]);
  assert.match(state.diagram.html,/sandbox|Content-Security-Policy/);
  assert.match(state.diagram.html,/script-src 'sha256-/);
});

test('no graph or denied graph keeps the old valid status snapshot', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin=await loadPlugin(()=>fakeReact);
  for(const message of ['ENOENT','permission denied']) {
    const state=await plugin.__test.loadPanel(fakeContext(async (_,file)=>{
      if(file.endsWith('/board.json')) return {ok:true,value:{text:JSON.stringify(sampleBoard())}};
      return {ok:false,error:{message}};
    }),'w1');
    assert.equal(state.status,'ready');
    assert.equal(state.board.requirements[0].id,'R-1');
    assert.equal(state.diagram.status,'unavailable');
    assert.match(state.diagram.reason,/回退/);
  }
});

test('a workspace without its own session never reads either artifact', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin=await loadPlugin(()=>fakeReact);
  const state=await plugin.__test.loadPanel(fakeContext(()=>{throw new Error('must not read')}),'w2');
  assert.equal(state.status,'no-session');
  assert.equal(state.diagram,undefined);
});

test('workspace HTML scripts, markup and declared child nodes are never reused', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin=await loadPlugin(()=>fakeReact);
  const html=graphExport().replace('<head>','<head><script>parent.__workspaceScriptExecuted=true</script><img src="https://attacker.invalid/leak">');
  const frame=plugin.__test.graphFrame(html);
  assert.doesNotMatch(frame,/__workspaceScriptExecuted|attacker\.invalid/);
  assert.equal((frame.match(/<script>/g)||[]).length,1);
  assert.match(frame,/if \(location.protocol !== 'about:'\)/);
  const data=JSON.parse(frame.match(/<script id="ff-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.graph.nodes[0].status,'hole');
  assert.equal(data.task_summary,'任务进度未知：未启用 OpenSpec');
});

test('invalid, oversized, duplicate-ID and dangling-edge exports are rejected', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin=await loadPlugin(()=>fakeReact);
  assert.throws(()=>plugin.__test.graphFrame('<script>not a graph</script>'),/ff-data/);
  assert.throws(()=>plugin.__test.graphFrame('x'.repeat(1024*1024+1)),/限制/);
  const html=graphExport();
  const data=JSON.parse(html.match(/<script id="ff-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  const make=d=>'<script id="ff-data" type="application/json">'+JSON.stringify(d)+'</script>';
  data.graph.nodes.push({...data.graph.nodes[0]});
  assert.throws(()=>plugin.__test.graphFrame(make(data)),/重复/);
  data.graph.nodes.pop();
  data.graph.edges.push({from:'a',to:'missing',kind:'flow'});
  assert.throws(()=>plugin.__test.graphFrame(make(data)),/未知节点/);
});

test('generated trusted template is reproducible from the source template', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin=await loadPlugin(()=>fakeReact);
  const frame=plugin.__test.graphFrame(graphExport());
  const canonical=fs.readFileSync(path.join(here,'../architecture-template.html'),'utf8');
  const styles=s=>s.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.equal(styles(frame),styles(canonical));
  assert.match(frame,/form-action 'none'/);
  assert.match(frame,/connect-src 'none'/);
});

test('incomplete host pages fall back even when the first page contains valid graph data', async (t) => {
  t.after(() => { delete globalThis.window; });
  const plugin=await loadPlugin(()=>fakeReact);
  for (const eof of [false,true]) {
    const state=await plugin.__test.loadPanel(fakeContext(async (_,file)=>{
      if(file.endsWith('/board.json')) return {ok:true,value:{text:JSON.stringify(sampleBoard())}};
      return {ok:true,value:{text:graphExport(),eof,lines:964}};
    }),'w1');
    assert.equal(state.status,'ready');
    assert.equal(state.diagram.status,eof ? 'ready' : 'unavailable');
    if(!eof) assert.match(state.diagram.reason,/未完整读取/);
  }
});
