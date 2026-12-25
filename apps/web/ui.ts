type Child = Node | string
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...children: Child[]) {
  const elem = document.createElement(tag)
  elem.className = cls
  elem.append(...children)
  return elem
}

const paths = {
  plus: 'M12 5v14M5 12h14',
  code: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 10h.1M10 10h.1M14 10h.1M18 10h.1M8 14h8',
  close: 'M6 6l12 12M18 6 6 18',
  help: 'M8 8a4 4 0 1 1 6 3.46Q12 12.4 12 14m0 4h.01',
  check: 'M4 12l5 5 11-11',
  back: 'M20 12H4m7-7-7 7 7 7',
  copy: 'M9 8h10q2 0 2 2v10q0 1-2 1H9q-1 0-1-2V10q0-2 1-2ZM4 15H3V3h12v1',
  share: 'M2 10 22 2l-6 20-5-8-9-4Zm9 4L22 2',
  exit: 'M10 3H4v18h6m-1-9h12m-5-5 5 5-5 5',
  play: 'M6 3v18l14-9Z',
  replay: 'M4 10a8.3 8.3 0 1 1 1 7M4 4v6h6',
  crown: 'M3 6l5 4 4-7 4 7 5-4-2 11H5ZM6 21h12',
  people: 'M9 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 1 0 0 9ZM2 21q0-6 7-6t7 6M16 4a4 4 0 0 1 0 7m2 4q4 1 4 6',
  clock: 'M12 6a8 8 0 1 1 0 16 8 8 0 1 1 0-16ZM9 2h6m-3 8v4l3 1',
}

export function icon(name: keyof typeof paths) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', paths[name])
  svg.append(path)
  return svg
}

export function button(label: string, action: () => void, cls = '', symbol?: keyof typeof paths) {
  const b = el('button', cls, label)
  b.type = 'button'
  if (symbol) b.prepend(icon(symbol))
  b.onclick = action
  return b
}

export function tool(label: string, image: keyof typeof paths, action: () => void) {
  const b = button('', action, 'tool', image)
  b.setAttribute('aria-label', label)
  return b
}

export function avatar(index: number) {
  const face = el('i', 'avatar a' + index, el('i'))
  face.setAttribute('aria-hidden', 'true')
  return face
}

export function person(name: string, self: boolean, host = false) {
  const label = el('bdi', 'name', name)
  label.title = name
  const group = el('div', 'person', label)
  if (host || self) group.append(el('small', '', [self && 'Вы', host && 'Ведущий'].filter(Boolean).join(' · ')))
  return group
}
