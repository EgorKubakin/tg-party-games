import type { Board } from '../../packages/shared/index.ts'
import { el } from './ui.ts'

// Keep the same keys across acknowledgements and timer-driven snapshots.
// A new task always gets new elements, so a held pointer can't hit a new task.
export function createBoard(onPress: (task: string, id: string) => void) {
  const prompt = el('h1', 'prompt')
  const hint = el('p', 'hint')
  const keys = el('div', 'keys')
  const question = el('div', 'question', prompt, hint)
  const node = el('div', 'board', question, keys)
  node.dataset.board = ''
  let previous: Board | undefined
  let controls: HTMLButtonElement[] = []

  function update(board: Board) {
    const { task, columns, buttons } = board
    if (board.prompt !== prompt.textContent) {
      prompt.textContent = board.prompt
      prompt.dataset.size = board.prompt.length > 75 ? 'long' : board.prompt.length > 15 ? 'medium' : 'short'
    }
    hint.textContent = board.hint
    const rows = Math.ceil(buttons.length / columns)
    keys.hidden = !buttons.length
    keys.style.setProperty('--cols', String(columns))
    keys.style.setProperty('--rows', String(rows))
    keys.dataset.dense = String(columns > 2 || rows > 3)
    if (previous?.task !== task || controls.length !== buttons.length ||
        buttons.some((b, i) => b.id !== previous?.buttons[i]?.id)) {
      controls = buttons.map(({ id }) => {
        const key = el('button')
        key.type = 'button'
        key.onclick = () => onPress(task, id)
        return key
      })
      keys.replaceChildren(...controls)
    }
    buttons.forEach((b, i) => {
      const key = controls[i]!
      if (key.textContent !== b.label) key.replaceChildren(el('span', '', b.label))
      key.className = 'key ' + b.style + (b.label.length > 4 ? ' word' : '')
      key.disabled = b.disabled
      key.setAttribute('aria-label', b.label || 'Кнопка ' + (i + 1))
    })
    previous = board
  }
  return { node, update }
}
