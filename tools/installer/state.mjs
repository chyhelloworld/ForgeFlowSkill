import fs from 'node:fs';
import { safe, read, digest, fail } from './files.mjs';
export const control = '.forgeflow/install';
export const hosts = ['codex', 'claude', 'dsh'];
// Host skill roots. DSH ranks a project .dsh/skills above .agents/skills, so a
// dedicated root keeps stale Codex copies from shadowing a DSH install.
export const hostRoots = { codex: '.agents/skills', claude: '.claude/skills', dsh: '.dsh/skills' };
export const baselineSkills = ['ff-intake', 'ff-grill', 'ff-spec', 'ff-design', 'ff-prove', 'ff-plan', 'ff-implement', 'ff-review', 'ff-deliver', 'ff-diagnose', 'ff-tdd', 'ff-handoff', 'ff-research', 'ff-retro', 'ff-writing-fragments', 'ff-writing-shape', 'ff-writing-beats'].sort();
export const architectureSkills = [...baselineSkills, 'ff-architecture-review'].sort();
export const derivationSkills = [...architectureSkills, 'ff-architecture-derive'].sort();
export const diagramSkills = [...derivationSkills, 'ff-diagram'].sort();
// Canonical sorted JSON array. Also read statically by validate_package.py.
export const currentSkills = ["ff-architecture-derive", "ff-architecture-review", "ff-deliver", "ff-design", "ff-diagnose", "ff-diagram", "ff-grill", "ff-handoff", "ff-implement", "ff-intake", "ff-plan", "ff-prove", "ff-research", "ff-retro", "ff-review", "ff-spec", "ff-tdd", "ff-writing-beats", "ff-writing-document", "ff-writing-fragments", "ff-writing-shape"];
export const sharedFiles = ['.forgeflow/ff-spec.mjs', ...['runtime', 'doctor', 'state', 'files'].map(name => `${control}/${name}.mjs`)];
// Project-local copy of the optional DSH plugin (installed only with --host dsh).
// sharedFiles stays unchanged so existing schema-1/2 state validation keeps working.
// The RSI evidence tool is host-independent; install it next to ff-spec.
export const rsiFile = '.forgeflow/ff-rsi.mjs';
// Optional external-review runner: host-independent, installed next to ff-spec.
export const reviewFile = '.forgeflow/ff-reviewer.mjs';
export const pluginDir = '.forgeflow/dsh-plugin';
export const pluginFiles = ['package.json', 'cordis.patch.yml', 'index.js', 'client.js', 'generate-board.mjs', 'architecture-input.mjs', 'render-architecture.mjs', 'architecture-template.html', 'ARCH-GROWER-LICENSE.txt', 'register.mjs', 'README.md'].map(name => `${pluginDir}/${name}`);
export function hostBase(host) {
  if (!hosts.includes(host)) fail('Unknown host');
  return hostRoots[host];
}
export function normalizeHosts(values) {
  if (!Array.isArray(values) || !values.length || values.some(host => !hosts.includes(host)) || new Set(values).size !== values.length) fail('Invalid hosts');
  return hosts.filter(host => values.includes(host));
}
export function hostsOf(state) {
  if (state.schema === 1 && !('hosts' in state)) return normalizeHosts([state.host]);
  if (state.schema !== 2 || 'host' in state) fail('Invalid install state schema');
  const selected = normalizeHosts(state.hosts);
  if (JSON.stringify(selected) !== JSON.stringify(state.hosts)) fail('Noncanonical state hosts');
  return selected;
}
export function fileHost(name) {
  // The plugin only makes sense for DSH, so remove-host dsh takes it along.
  if (pluginFiles.includes(name)) return 'dsh';
  return hosts.find(host => name.startsWith(`${hostBase(host)}/`));
}
export function owned(name) {
  if (/^\.(agents|claude|dsh)\/skills\/ff-[a-z-]+\/.+/.test(name)) return;
  if (pluginFiles.includes(name)) return;
  if (name === rsiFile) return;
  if (name === reviewFile) return;
  if (sharedFiles.includes(name)) return;
  fail('Invalid managed path');
}
export function validateState(project, state) {
  if (!state || !state.files || typeof state.files !== 'object' || Array.isArray(state.files)) fail('Invalid install state');
  const selected = hostsOf(state);
  for (const [name, hash] of Object.entries(state.files)) {
    owned(name); safe(project, name);
    if (!/^[a-f0-9]{64}$/.test(hash)) fail('Invalid managed hash');
    const host = fileHost(name);
    if (host && !selected.includes(host)) fail('Managed host disagrees with state');
  }
  if (!['full', 'skills-only'].includes(state.mode)) fail('Invalid install mode');
  // Schema 1 may be an old three-helper installation. Do not rewrite it on read.
  const required = state.schema === 2 ? sharedFiles : sharedFiles.slice(0, 3);
  if (required.some(name => !state.files[name])) fail('Missing shared entry in state');
  let priorEntries;
  for (const host of selected) {
    const entries = Object.keys(state.files).filter(name => name.startsWith(`${hostBase(host)}/`) && /^ff-[a-z-]+\/SKILL\.md$/.test(name.slice(hostBase(host).length + 1)));
    const names = entries.map(name => name.slice(hostBase(host).length + 1).split('/')[0]).sort();
    const key = JSON.stringify(names);
    if (![baselineSkills, architectureSkills, derivationSkills, diagramSkills, currentSkills].some(names => key === JSON.stringify(names))) fail('Expected complete legacy or current skill inventory');
    if (priorEntries && priorEntries !== key) fail('Mixed skill inventory across installed hosts');
    priorEntries = key;
  }
  if ('skillOverrides' in state) {
    const overrides = state.skillOverrides;
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) fail('Invalid skill overrides');
    for (const [name, entry] of Object.entries(overrides)) {
      if (!currentSkills.includes(name) || !entry || typeof entry !== 'object' || Array.isArray(entry) || Object.keys(entry).sort().join(',') !== 'hash,sourceHash,version') fail('Invalid skill override entry');
      if (typeof entry.version !== 'string' || !/^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(entry.version) || !/^[a-f0-9]{64}$/.test(entry.hash) || !/^[a-f0-9]{64}$/.test(entry.sourceHash)) fail('Invalid skill override pin');
      if (selected.some(host => !state.files[`${hostBase(host)}/${name}/SKILL.md`])) fail('Skill override missing installed skill');
    }
  }
  return state;
}
export function loadState(project) {
  const file = safe(project, `${control}/state.json`);
  return fs.existsSync(file) ? validateState(project, read(file)) : null;
}
export function checkOwned(project, state, host) {
  if (host && !hostsOf(state).includes(host)) fail('Requested host is not installed');
  for (const [name, expected] of Object.entries(state?.files ?? {})) {
    if (host && fileHost(name) && fileHost(name) !== host) continue;
    if (digest(safe(project, name)) !== expected) fail(`User modification: ${name}; preserve/restore your file before retrying`);
  }
}
export function assertIdle(project) {
  for (const name of ['lock', 'pending.json']) {
    if (fs.existsSync(safe(project, `${control}/${name}`))) fail('Installation busy or pending transaction; inspect before doctor/CLI');
  }
}
