import { lstat, realpath, readFile } from 'node:fs/promises'
import path from 'node:path'

const changed = '工作区已变化，请重新读取。'
const manual = '不能唯一确认本机工作区，请手动打开快照。'

async function locate(host, expected) {
  const focus = await host.call('workspace.readContext')
  if (!focus) return { error: '没有聚焦的工作区，请先选择项目。' }
  if (!focus.workspaceId) return { error: manual }
  if (expected !== null && focus.workspaceId !== expected) return { error: changed }
  expected = focus.workspaceId
  const list = await host.call('workspace.list')
  if ((await host.call('workspace.readContext'))?.workspaceId !== expected) return { error: changed }
  const matches = list.workspaces.filter(row => row.id === expected)
  if (list.truncated || matches.length !== 1) return { error: manual }
  const {id, path: root, hostId, kind, name, projectId} = matches[0]
  // Null host is documented for local project-group folders only.
  if (!(hostId === 'local' || (kind === 'folder' && hostId === null)) ||
      !['worktree','folder'].includes(kind) || !path.isAbsolute(root) ||
      /^[\\/]{2}/.test(root) || (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(root)))
    return { error: manual }
  return { id, root: path.resolve(root), hostId, kind, name, projectId }
}

async function readSnapshot(root) {
  const dir = path.join(root, '.forgeflow')
  const file = path.join(dir, 'board.json')
  for (const item of [root, dir, file]) {
    const stat = await lstat(item)
    if ((item === file ? !stat.isFile() || stat.nlink !== 1 : !stat.isDirectory()) ||
        path.relative(item, await realpath(item)) !== '') return { error: '路径含链接或不是普通文件，请核对来源。' }
    if (item === file && stat.size > 900000) return { error: '快照过大，请用 Source 查看。' }
  }
  const text = await readFile(file, 'utf8')
  if (Buffer.byteLength(JSON.stringify(text)) > 990000) return { error: '快照超过传输限制，请用 Source 查看。' }
  return { text }
}

export default function activate(orca) {
  orca.panels.handle('snapshot', async (id, {panel, signal}) => {
    if (panel.surface !== 'panel' || panel.contributionId !== 'overview' || (id !== null && typeof id !== 'string'))
      return {error: manual}
    try {
      const before = await locate(orca.host, id)
      if (before.error) return before
      if (signal.aborted) return {error: changed}
      const result = await readSnapshot(before.root).catch(e => ({
        error: e.code === 'ENOENT' ? '未找到快照，请核对工作区或先用 FF 生成。' :
          ['EPERM','EACCES','ERR_ACCESS_DENIED'].includes(e.code) ? '没有读取权限，请核对文件权限。' : '读取失败，请核对文件。'
      }))
      const after = await locate(orca.host, before.id)
      if (signal.aborted || JSON.stringify(before) !== JSON.stringify(after)) return {error: changed}
      return { ...result, id: before.id, root: before.root, name: before.name }
    } catch {
      return {error: '无法核对工作区，请检查宿主版本及工作区读取权限。'}
    }
  })
}
