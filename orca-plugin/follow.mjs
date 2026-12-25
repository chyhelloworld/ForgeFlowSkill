export function follow(orca, show) {
  let epoch = 0
  let last
  async function refresh(event) {
    const ticket = ++epoch
    const previous = last
    last = undefined
    show({error:'正在核对工作区…'})
    try {
      // Desktop frames may omit workspaceId. The worker resolves it before and after I/O.
      const focus = event ? event.context : await orca.host.call('workspace.readContext')
      if (ticket !== epoch) return
      if (!focus) return show({error:'未选择工作区。'})
      const data = await orca.plugin.request('snapshot', focus.workspaceId ?? null)
      if (ticket !== epoch) return
      if (data.error) return show(data)
      const now = await orca.host.call('workspace.readContext')
      if (ticket !== epoch) return
      if (!now || !data.id || (focus.workspaceId && data.id !== focus.workspaceId) ||
          (now.workspaceId && data.id !== now.workspaceId))
        return show({error:'工作区已变化，请重新读取。'})
      last = data
      show({...data, same: previous?.id === data.id && previous.root === data.root && previous.text === data.text})
    } catch {
      if (ticket === epoch) show({error:'工作进程不可用，请核对权限或手动打开快照。'})
    }
  }
  orca.on('workspace.changed', refresh) // includes the initial context
  return () => refresh()
}

export function watchDocument(api, show) {
  return api.onDidChange(({content, version}) => show({
    text: content.kind === 'text' ? content.text : '',
    name: '已打开的 board.json · 文档版本 ' + version
  }))
}
