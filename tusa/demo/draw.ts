export const ink = '#201d38',
  white = '#fff',
  palette = ['#42a6ff', '#ff6172', '#ffca38', '#47d7a5']
export const dark = ['#1963cd', '#dd334e', '#e5851d', '#158d79']
export let c: CanvasRenderingContext2D

export function withContext<T>(ctx: CanvasRenderingContext2D, draw: () => T): T {
  const previous = c
  c = ctx
  try { return draw() } finally { c = previous }
}
export function use(el: HTMLCanvasElement, w: number, h: number, ratio = 2) {
  const width = Math.max(1, Math.round(w * ratio)),
    height = Math.max(1, Math.round(h * ratio))
  if (el.width !== width || el.height !== height) {
    el.width = width
    el.height = height
  }
  c = el.getContext('2d')!
  c.setTransform(width / w, 0, 0, height / h, 0, 0)
  c.lineCap = c.lineJoin = 'round'
  c.clearRect(0, 0, w, h)
}
export type Color = string | CanvasGradient
export function grad(y: number, y2: number, a: string, b: string) {
  const g = c.createLinearGradient(0, y, 0, y2)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  return g
}
export function local(x: number, y: number, scale: number, r: number, draw: () => void) {
  c.save()
  c.translate(x, y)
  c.rotate(r)
  c.scale(scale, scale)
  draw()
  c.restore()
}
function style(color: Color, sw: number, edge: string, p?: Path2D) {
  if (color) {
    c.fillStyle = color
    p ? c.fill(p) : c.fill()
  }
  if (sw) {
    c.lineWidth = sw
    c.strokeStyle = edge
    p ? c.stroke(p) : c.stroke()
  }
}
export function rect(x: number, y: number, w: number, h: number, r: number, color: Color, sw = 0, e = ink) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  style(color, sw, e)
}
export function oval(x: number, y: number, w: number, h: number, color: Color, sw = 0, e = ink, r = 0) {
  c.beginPath()
  c.ellipse(x, y, Math.max(0, w), Math.max(0, h), r, 0, 2 * Math.PI)
  style(color, sw, e)
}
export function dot(x: number, y: number, r: number, color: Color, sw = 0, e = ink) {
  oval(x, y, r, r, color, sw, e)
}
export function path(d: string, color: Color, sw = 0, e = ink) {
  style(color, sw, e, new Path2D(d))
}
export function line(x: number, y: number, x2: number, y2: number, sw: number, color: string) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x2, y2)
  style('', sw, color)
}
export function txt(
  t: string | number,
  x: number,
  y: number,
  s: number,
  color = ink,
  weight = 900,
  maxW = 960,
  heading = false,
) {
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = weight + ' ' + s + 'px ' + (heading ? 'Unbounded' : 'Nunito') + ', sans-serif'
  c.fillText(String(t), x, y, maxW)
}
export function star(x: number, y: number, size: number, color: Color, sw = 0, rot = 0, points = 5) {
  c.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i * Math.PI) / points - Math.PI / 2,
      r = size * (i % 2 ? (points === 4 ? 0.32 : 0.54) : 1)
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  c.closePath()
  style(color, sw, ink)
}
export function face(x = 0, y = 0) {
  for (const s of [-1, 1]) {
    oval(x + s * 24, y, 5.5, 9, ink)
    dot(x + s * 24 - 1.5, y - 3, 1.8, white)
    oval(x + s * 34, y + 13, 9, 4.5, '#ff838a')
  }
  path('M' + (x - 8) + ' ' + (y + 8) + 'q8 11 16 0', '', 4)
}
export function coin() {
  oval(0, 7, 64, 62, '#ef8c20', 6)
  for (let i = -2; i <= 2; i++) line(i * 19, 42, i * 19, 64 - Math.abs(i) * 6, 4, '#a4541e')
  dot(0, -3, 62, grad(-62, 58, '#fff686', '#ffb419'), 6)
  dot(0, -3, 47, '#eda01e', 3, '#c77311')
  dot(1, 0, 43, '#ffce32')
  path('M-51 -19Q-43 -45 -19 -53M16 48Q40 40 48 20', '', 7, '#fff9b2')
  star(0, 2, 36, '#d47714', 0, 0.1)
  star(0, -4, 36, '#fff799', 3, 0.1)
}
export function ball() {
  dot(0, 0, 64, '#ced4ea', 6)
  dot(-5, -6, 57, white)
  path(
    'M-5 -24L18 -9L10 17L-18 17L-25 -9Z M-21 -60L7 -63L17 -50L-6 -44Z M44 -46L60 -24L50 -8L35 -20Z M41 21L58 21L42 48L28 45Z M-20 42L1 54L-6 63L-34 54Z M-56 -28L-45 -8L-54 16L-64 4Z',
    ink,
  )
  path('M-6 -44L-5 -24M18 -9L40 -23M10 17L32 39M-18 17L-22 45M-25 -9L-48 -8', '', 3)
}
export function fish() {
  path('M-39 1 Q-104 -55 -83 0 Q-94 49 -38 17Z', '#ffba28', 6)
  path('M-31 -28Q-35 -70 15 -35Z M-30 30Q-15 66 8 32Z', '#ffba28', 5)
  oval(7, 0, 65, 41, grad(-38, 28, '#ff9b55', '#ff506a'), 6)
  path('M-47 16Q12 48 64 10Q30 62 -32 31Z', '#fff2c2')
  path('M-27 -30Q-47 -4 -28 30M-3 -34Q-22 6 -4 33', '', 10, '#fff1c8')
  path('M1 0Q-32 -11 -12 12Q-2 22 5 10', '#ffa32f', 4)
  dot(39, -7, 14, white, 4)
  dot(43, -8, 8, ink)
  dot(45, -11, 2, white)
  path('M52 9Q56 16 68 9', '', 4)
}
export function boom() {
  path('M0 -46Q-9 -81 18 -86Q39 -88 41 -64Q43 -43 65 -61', '', 12)
  path('M0 -46Q-9 -81 18 -86Q39 -88 41 -64Q43 -43 65 -61', '', 5, '#ffb352')
  star(66, -65, 28, '#ffcc2e', 4, 0.3, 7)
  dot(66, -65, 8, white)
  rect(-22, -59, 42, 30, 7, '#807db0', 5)
  dot(0, 8, 60, '#2e2c4c', 7)
  dot(-5, -1, 50, '#49476c')
  path('M-42 -12Q-37 -29 -20 -34', '', 8, '#bfc9ea')
  path('M-25 0l16 7M25 0L9 7M-9 26Q0 15 9 26', '', 6, white)
}
export function gem() {
  path('M0 -76L46 -22L33 41L0 72L-39 38L-49 -20Z', '#44e0fa', 6)
  path('M0 -73L-20 -17L-46 -19Z M-20 -17L26 -21L0 55Z', '#e7ffff')
  path('M0 -73L26 -21L44 -21Z M-46 -18L-21 -16L0 68L-37 34Z', '#1bafdf')
  path('M26 -19L44 -20L31 40L0 69Z', '#4875d6')
}
export function ship(i = 0) {
  path('M-11 -29Q47 0 -11 29L-21 0Z', '#f85d61', 5)
  path('M-55 -4Q-36 -14 -21 -7L-18 9Q-36 12 -55 -4Z', '#ffd43f', 4)
  path('M-26 -21Q10 -23 35 0Q10 26 -26 21L-20 0Z', palette[i], 5)
  dot(3, 0, 12, '#bafff9', 4)
  dot(7, -4, 4, white)
}
export function penguin(i = 0, blink = false) {
  const blue = '#242446'
  const scarf = palette[i]
  path('M-55 1Q-110 -28 -115 2Q-108 28 -55 33Z', blue, 6)
  path('M52 -4Q99 -58 103 -31Q109 -6 65 34Z', blue, 6)
  path('M-65 -24Q-90 -42 -132 -27L-116 -15L-125 2Q-102 -8 -57 5Z', scarf, 6)
  path('M-103 -31L-97 -10M-93 -34L-87 -11', '', 5, white)
  oval(0, 0, 77, 87, blue, 7)
  path('M-60 -34Q-51 -66 -14 -73', '', 8, '#454974')
  oval(0, 38, 61, 46, '#d5e9ff')
  oval(1, 30, 57, 42, white)
  rect(-72, -2, 144, 26, 13, scarf, 5)
  path('M-47 3Q-24 8 24 6', '', 5, '#ffffff8c')
  path('M-58 -21C-58 -55 -18 -68 0 -43C18 -68 58 -55 58 -21C58 23 -58 23 -58 -21', white)
  for (const s of [-1, 1]) {
    if (blink) path('M' + s * 39 + ' -30l' + s * -16 + ' 10l' + s * 15 + ' 7', '', 6)
    else {
      oval(s * 28, -22, 7, 10, ink)
      dot(s * 28 - 2, -26, 2.7, white)
    }
    oval(s * 42, -9, 10, 5, '#ff98a2')
    oval(s * 43, 74, 30, 15, '#ffae22', 5, ink, s * 0.21)
    oval(s * 44, 69, 14, 3, '#ffdf67', 0, ink, s * 0.21)
  }
  path('M-15 -11Q0 -24 15 -11Q0 6 -15 -11', '#ffac18', 4)
}
export function car(i: number) {
  rect(-67, -36, 122, 72, 22, '#17192e', 5)
  rect(-78, -29, 154, 58, 18, palette[i], 5)
  rect(-56, -31, 86, 62, 16, grad(-28, 26, '#86eafb', '#484562'), 5)
  rect(-41, -29, 48, 58, 8, palette[i], 4)
  path('M33 -8H72V8H33 M-41 -8H7V8H-41 M-74 -8H-59V8H-74', white)
  rect(-84, -33, 17, 66, 5, palette[i], 5)
  for (const side of [1, -1]) {
    rect(53, side * 16 - 7, 17, 14, 6, '#fff797', 3)
    rect(-81, side * 15 - 5, 10, 10, 4, '#ff4e46', 2)
  }
}
