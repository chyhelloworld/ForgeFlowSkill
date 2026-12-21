import { follow, watchDocument } from './follow.mjs'
import { render } from './view.mjs'

const target = document.querySelector('main')
const full = document.body.classList.contains('editor')
function show(data) {
  const state = {pick:0,page:0}
  // Only page navigation keeps the feedback choice within this exact scope.
  function selectRecord(index) {
    const picker = target.querySelector('.record')
    if (!picker) return
    picker.selectedIndex = index
    target.querySelectorAll('textarea').forEach((box,i)=>{ box.hidden = i !== index })
  }
  function draw(focus) {
    target.innerHTML = render(data, full, state)
    if (focus) target.querySelector(focus)?.focus()
  }
  target.onchange = event => {
    if (event.target.matches('.record')) {
      selectRecord(event.target.selectedIndex)
    } else if (event.target.matches('select')) {
      state.pick = Number(event.target.value)
      draw('select')
    }
  }
  target.onclick = event => {
    const button = event.target
    if (button.matches('[data-page]')) {
      const index = target.querySelector('.record')?.selectedIndex ?? 0
      state.page = Number(button.dataset.page)
      draw('[aria-pressed=true]')
      selectRecord(index)
    }
    if (button.matches('[data-copy]')) {
      const box = target.querySelector('textarea:not([hidden])')
      box.focus()
      box.select()
    }
  }
  draw()
}
show({ error: '等待宿主提供资料…' })
if (full) watchDocument(window.orca.document, show)
else document.querySelector('#refresh').onclick = follow(window.orca, show)
