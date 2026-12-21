import { test, assert, mockEditorHost } from 'orca/testing'
import { watchDocument } from './follow.mjs'
test('Read-only view follows replacements and never posts edits', async () => {
  const host = mockEditorHost({text:'before'})
  const seen: string[] = []
  watchDocument(host.orca.document, data => seen.push(data.text))
  host.replace('after')
  await host.flush()
  assert.deepEqual(seen, ['before','after'])
  assert.deepEqual(host.edits, [])
  host.dispose()
})
