import { type Id, type Frame, type State } from '../packages/games/src/index.ts'
import type { Actor } from '../packages/games/src/model.ts'
import {
  c,
  use,
  rect,
  oval,
  dot,
  path,
  grad,
  star,
  txt,
  local,
  line,
  ink,
  white,
  palette,
  dark,
  penguin,
  coin,
  car,
  boom,
  ball,
  gem,
  ship,
  fish,
} from './draw.ts'

const glow = '#ffffff68'
const bg = (a: string, b: string) => rect(0, 0, 960, 600, 0, grad(0, 600, a, b))
function tag(x: number, y: number, t: string, col = white, width = 132) {
  rect(x - width / 2, y - 18, width, 37, 13, col, 3)
  txt(t, x, y + 1, 21, ink, 1000, width - 10)
}
function ripples(t: number, color: string) {
  for (let i = 0; i < 60; i++) {
    const x = ((i * 511) % 1030) - 30 + 8 * Math.sin(t * 0.001 + i),
      y = ((i * 131) % 590) + 8
    oval(x, y, 10 + (i % 6) * 5, 3, color)
  }
}
function pawn(i: number) {
  oval(-10, 14, 9, 7, dark[i], 3)
  oval(10, 14, 9, 7, dark[i], 3)
  rect(-19, -20, 38, 35, 15, palette[i], 3)
  rect(-15, -12, 30, 19, 10, white, 2.4)
  oval(-6, -3, 2.5, 4, ink)
  oval(6, -3, 2.5, 4, ink)
  line(-7, -16, 3, -16, 2.5, glow)
}
function players(
  actors: Actor[],
  id: Id,
  cd: number[] = [],
  jump: number[] = [],
  holder = -1,
  teams = false,
) {
  actors.forEach((a, i) => {
    if (!a.alive) return
    const j = jump[i] || 0,
      t = teams ? i % 2 : i
    oval(a.x, a.y + 15, 21, 7, '#18244338')
    local(a.x, a.y - j, 1 + j / 125, 0.0, () => {
      const r = a as Actor & { cd?: number; cargo?: number; stun?: number }
      const cooldown = cd[i] ?? r.cd ?? 0
      if (holder === i) dot(0, 0, 32, '#ff55384d', 4, '#ff4629')
      else if (id === 'ice') dot(0, 0, 27, palette[i], 2, white)
      if (id === 'ice') {
        local(0, -2, 0.25, Math.max(-0.42, Math.min(0.42, a.vx * 0.0014)), () => penguin(i))
      } else if (id === 'space') {
        local(0, 0, 0.68, Math.atan2(a.vy, a.vx), () => ship(i))
      } else if (id === 'maze') {
        local(0, 0, 0.82, 0, () => pawn(i))
      } else {
        local(0, 0, 1, Math.sin((a.x + a.y) / 14) * 0.09, () => pawn(t))
      }
      if (cooldown) {
        rect(-15, 22, 30, 6, 3, ink)
        const max = id === 'lava' ? 800 : id === 'football' ? 440 : cd.length ? 1600 : 2400
        rect(-14, 23, Math.max(1, 28 * (1 - cooldown / max)), 4, 2, white)
      }
      const y = a.y < 49 ? 41 : id === 'ice' ? -40 : -36
      if (holder === i) {
        local(0, y, 0.31, 0.05, boom)
      } else if (id !== 'maze' || actors.length > 2) {
        const cargo = r.cargo ? ' · ' + r.cargo : '',
          w = cargo ? 68 : 32
        rect(-w / 2, y - 12, w, 24, 10, palette[i], 2)
        txt(i + 1 + cargo, 0, y + 1, 17, ink, 1000, w - 4)
      }
      if (r.stun) for (let k = -1; k <= 1; k++) star(16 * k, -16 + Math.abs(k) * 4, 8, '#ffe33b', 1.8)
    })
  })
}
function ice(s: State<'ice'>, ms: number) {
  bg('#47c6ed', '#208cca')
  ripples(ms, '#a4edff75')
  for (let i = 0; i < 15; i++) {
    const x = (i * 149) % 960,
      y = (i * 241 + 80) % 600
    local(x, y, 0.4 + (i % 4) * 0.24, i * 0.17, () => {
      path('M-34 -12L-7 -26L32 -13L35 11L-12 22L-39 6Z', '#76d3f5', 2, '#2996c7')
      path('M-34 -12L-7 -26L32 -13L23 4L-12 10L-39 0Z', '#e7ffff')
    })
  }
  const { rx, ry } = s
  oval(480, 314, rx, ry, '#73c8ef', 5, '#1064ad')
  oval(480, 300, rx, ry, grad(70, 535, '#eaffff', '#94e3ff'), 8, white)
  c.save()
  c.clip()
  for (let i = 0; i < 14; i++) {
    const t = i * 0.448,
      x = 480 + Math.cos(t) * rx,
      y = 300 + Math.sin(t) * ry
    local(x, y, rx / 415, t, () => path('M0 0L-32 10L-28 -5L-65 -9M-28 -5L-45 -23', '', 3, '#58bee182'))
  }
  for (let i = 0; i < 8; i++) {
    const x = 100 + ((i * 311) % 760),
      y = 90 + ((i * 219) % 410)
    line(x - 39, y + 12, x + 22, y - 13, 5, glow)
    line(x - 8, y + 7, x + 32, y - 9, 3, glow)
    star(x - 27, y, 10, white, 0, 0, 4)
  }
  c.restore()
  players(s.actors, 'ice', s.cooldown)
}
function football(s: State<'football'>) {
  bg('#269367', '#228364')
  rect(60, 50, 840, 500, 0, '#5cc875')
  for (let j = 0; j < 6; j++) rect(60 + j * 140, 50, 70, 500, 0, '#4fc173')
  rect(60, 50, 840, 500, 2, '', 5, white)
  line(480, 50, 480, 550, 4, white)
  dot(480, 300, 82, '', 4, white)
  dot(480, 300, 6, white)
  for (const g of s.goals) {
    const ang = { left: 0, right: Math.PI, top: Math.PI / 2, bottom: -Math.PI / 2 }[g.side]
    local(g.x, g.y, 1, ang, () => {
      rect(0, -125, 94, 250, 0, '', 4, white)
      rect(-36, -g.width / 2, 36, g.width, 0, palette[g.owner], 5)
      for (let j = -g.width / 2 + 12; j <= g.width / 2 - 12; j += 16) line(-35, j, -1, j, 2, glow)
      line(-18, -g.width / 2, -18, g.width / 2, 3, glow)
      line(0, -g.width / 2, 0, g.width / 2, 7, palette[g.owner])
    })
  }
  players(s.actors, 'football', s.cooldown, [], -1, s.teams)
  oval(s.ball.x, s.ball.y + 11, 14, 6, '#0003')
  local(s.ball.x, s.ball.y, 0.24, (s.ball.x + s.ball.y) * 0.05, ball)
  if (s.restart) tag(480, 300, 'ГОЛ!', '#ffde54', 130)
}
function paint(s: State<'paint'>) {
  bg('#b8b8d5', '#9d9fbd')
  s.cells.forEach((v, i) => {
    const x = (i % s.cols) * s.size,
      y = Math.floor(i / s.cols) * s.size
    rect(x + 1, y + 1, s.size - 2, s.size - 2, 5, v < 0 ? '#f7f6fc' : palette[v])
    if (v >= 0) rect(x + 5, y + 5, 28, 5, 2, '#ffffff3b')
  })
  players(s.actors, 'paint')
}
function mine(s: State<'gold'> | State<'space'>, ms: number) {
  const space = 'asteroid' in s
  if (space) {
    bg('#202354', '#493d82')
    for (let i = 0; i < 128; i++) dot((i * 2911) % 960, (i * 133) % 600, (i % 3) + 1, '#ffffff75')
    const rock = (x: number, y: number, r: number) => {
      local(x, y, r / 55, x * 0.001 + ms * 0.0001, () => {
        dot(0, 0, 55, grad(-46, 38, '#b1acdc', '#5f5c99'), 5)
        for (const [u, v, d] of [
          [15, -11, 16],
          [-20, 18, 11],
          [17, 28, 6],
          [-20, -30, 8],
        ]) {
          dot(u, v, d, '#c7c0eb')
          dot(u, v - 3, d, '#646099')
        }
      })
    }
    const a = s.asteroid
    rock(a.x, a.y, a.r)
    for (const d of s.debris) {
      dot(d.x, d.y, d.r + 3, '#f95969')
      rock(d.x, d.y, d.r)
    }
    for (const p of s.crystals) local(p.x, p.y, 0.216, 0.2 * Math.sin(ms * 0.004 + p.x), gem)
  } else {
    bg('#fed08d', '#f2b475')
    for (let i = 0; i < 86; i++) {
      const x = (i * 233) % 944,
        y = (i * 117) % 590
      oval(x, y, 6 + (i % 9), 4, '#ce83463b')
      oval(x + 11, y - 6, 5, 3, '#fff5b840')
    }
    for (const p of s.coins) {
      dot(p.x, p.y, 17, '#ffff9577')
      local(p.x, p.y, 0.205, 0.26 * Math.sin(ms * 0.004 + p.x), coin)
    }
  }
  const bases = space ? s.stations : s.bases
  bases.forEach(({ x, y }, i) => {
    dot(x, y, s.baseRadius + 2, dark[i], 4)
    dot(x, y, s.baseRadius - 4, palette[i], 3, white)
    c.save()
    c.setLineDash([6, 7])
    dot(x, y, s.baseRadius - 10, '', 3, white)
    c.restore()
    txt(i + 1, x, y + 2, 33)
  })
  players(s.actors, space ? 'space' : 'gold')
}
function maze(s: State<'maze'>) {
  bg('#41337a', '#201941')
  rect(s.left, s.top, s.cols * s.size, s.rows * s.size, 4, '#c8bcfc')
  for (let i = 0; i < s.cols * s.rows; i++)
    dot(48 + (i % s.cols) * 48, 60 + Math.floor(i / s.cols) * 48, 3, '#9587d3')
  for (const { x1, y1, x2, y2, door, open } of s.walls) {
    if (door && open) {
      c.save()
      c.setLineDash([2, 8])
      line(x1, y1, x2, y2, 4, '#25ab80')
      c.restore()
    } else {
      line(x1, y1, x2, y2, 9, ink)
      line(x1, y1 - 1, x2, y2 - 1, 5, door ? '#ff5b56' : '#6155ad')
      if (door) dot((x1 + x2) / 2, (y1 + y2) / 2, 6, '#ff8264', 2)
    }
  }
  txt('Смена дверей через ' + (s.swapIn / 1000).toFixed(1) + ' с', 480, 18, 20, white)
  star(s.goal.x, s.goal.y, 22, '#ffdb3b', 3)
  players(s.actors, 'maze')
}
function lava(s: State<'lava'>, ms: number) {
  bg('#ff662c', '#da3028')
  ripples(ms, '#ffb23993')
  for (let i = 0; i < 42; i++) {
    const x = (i * 1957) % 960,
      y = (i * 163) % 600
    dot(x, y, 5 + 5 * Math.sin(ms * 0.005 + i), '#ffa42d', 3, '#ffdd43')
  }
  for (const p of s.platforms) {
    local(p.x, p.y, p.size / 90, 0, () => {
      rect(-45, -35, 90, 90, 15, '#413056', 4)
      rect(
        -45,
        -45,
        90,
        90,
        15,
        p.warning ? (Math.sin(ms * 0.018) > 0 ? '#ffe075' : '#ffb983') : '#b4accf',
        4,
      )
      path('M-35 -22Q-37 -36 -22 -36H18', '', 5, '#ffffff80')
      if (p.warning) {
        path('M-45 19L-29 10L-32 0L-18 -9M45 -27L25 -16L34 -4L24 0', '', 4)
        txt('!', 0, 3, 49, '#b02a23', 1000)
      }
    })
  }
  players(s.actors, 'lava', s.cooldown, s.jump)
}
function bomb(s: State<'bomb'>, ms: number) {
  bg('#372358', '#281c4d')
  rect(50, 40, 860, 520, 26, '#9b75dc', 6, ink)
  rect(60, 50, 840, 500, 18, '#694aaa', 4, '#e4b7ff')
  for (let i = 0; i < 14; i++)
    for (let j = 0; j < 8; j++) {
      rect(65 + i * 60, 65 + j * 60, 50, 50, 9, '#ffffff0d')
      dot(90 + i * 60, 90 + j * 60, 3, '#ffffff38')
    }
  for (let i = 0; i < 6; i++)
    star(28 + (i % 2) * 904, 116 + Math.floor(i / 2) * 175, 12, '#ffcf35', 0, 0.1, 4)
  if (s.holder >= 0) {
    const a = s.actors[s.holder]
    dot(a.x, a.y, 53 + 7 * Math.sin(ms * 0.012), '#ff55353b', 3, s.lock ? '#ffd645' : '#ff8171')
  }
  players(s.actors, 'bomb', s.cooldown, [], s.holder)
}
function heat(s: State<'heat'>, ms: number) {
  bg('#3a3658', '#272441')
  const h = 536 / s.cars.length
  for (let i = 0; i < 20; i++) {
    rect(28 + i * 46, 7, 46, 16, 2, i % 2 ? white : '#ff5665')
    rect(28 + i * 46, 577, 46, 16, 2, i % 2 ? white : '#ff5665')
  }
  s.cars.forEach((v, i) => {
    const y = 32 + h * i,
      cy = y + h * 0.59
    rect(26, y + 1, 908, h - 2, 10, '#534f6a', 3)
    for (let k = 0; k < 15; k++) line(49 + k * 57, cy, 75 + k * 57, cy, 4, '#ffffff4d')
    for (let k = 0; k < 8; k++)
      for (let j = 0; j < 2; j++) rect(871 + j * 14, cy - 48 + k * 12, 14, 12, 0, (k + j) % 2 ? white : ink)
    const x = 110 + (750 * v.distance) / s.finish
    local(x, cy, 0.82, 0, () => {
      if (v.gas) {
        const d = 28 + 16 * Math.sin(ms * 0.05)
        for (let j of [-1, 1]) line(-87, 15 * j, -87 - d, 15 * j, 9, '#ffb831')
      }
      car(i)
      txt(i + 1, -16, 3, 23)
      if (v.lock)
        for (let k = 0; k < 3; k++) dot(25 + k * 13, -25 - ((ms / 25 + k * 15) % 45), 10 + 4 * k, '#ebebf8b5')
    })
    txt(Math.floor(v.distance) + ' / 1200 м', 143, y + 25, 22, white)
    txt(Math.round(v.speed) + ' км/ч', 367, y + 25, 22, white)
    rect(495, y + 14, 220, 19, 10, ink)
    if (v.heat)
      rect(
        498,
        y + 17,
        (214 * v.heat) / 100,
        13,
        7,
        v.heat > 80 ? '#ff5257' : v.heat > 50 ? '#ffdc50' : '#5ce9b2',
      )
    txt(v.lock ? 'ПЕРЕГРЕВ' : Math.floor(v.heat) + ' %', 813, y + 25, 21, v.lock ? '#ff9b96' : white)
  })
}
function reaction(s: State<'reaction'>, ms: number) {
  const show = s.phase === 'signal',
    win = s.delta.some((x) => x > 0)
  bg(show && s.target ? '#48cbb1' : '#6752bc', '#302260')
  for (let k = 0; k < 22; k++)
    local(480, 269, 1, (k * Math.PI) / 11 + ms / 18000, () => path('M0 0L-34 620H34Z', '#ffffff0a'))
  dot(480, 256, 166, '#130d3763')
  dot(480, 246, 166, '#322b59', 7, ink)
  dot(480, 246, 146, '#201e3d', 5, '#8b7ed2')
  if (s.phase === 'wait') {
    for (let i = -1; i <= 1; i++) dot(480 + i * 43, 245, 12, '#b4a1f4')
  } else if (!show) {
    txt(win ? 'Успели!' : s.target ? 'Поздно!' : 'Обманка', 480, 253, 38, white, 900, 257, true)
  } else if (s.target) star(480, 244, 116, '#33ed8b', 6, 0.1)
  else {
    c.save()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold 174px Arial, sans-serif'
    c.fillStyle = '#ff6761'
    c.fillText(s.symbol, 480, 250)
    c.restore()
  }
  txt('Цель — зелёная звезда', 480, 40, 28, white)
  star(272, 37, 19, '#33ed8b', 2)
  const w = 840 / s.scores.length
  s.scores.forEach((score, i) => {
    const x = 60 + w * i + w / 2
    rect(x - w / 2 + 8, 439, w - 16, 123, 20, palette[i], 5)
    const label = s.delta[i] === 1 ? '+1' : s.delta[i] < 0 ? 'Фальстарт −1' : 'Игрок ' + (i + 1)
    txt(label, x, 469, 22, ink, 1000, w - 19)
    txt(score + ' / 7', x, 519, 35, ink, 900, w - 19, true)
  })
}
function tower(s: State<'tower'>) {
  bg('#84c5fd', '#fff2c2')
  for (let i = 0; i < 8; i++) {
    const x = (i * 347) % 960,
      y = 120 + ((i * 223) % 343)
    oval(x, y, 60, 17, '#ffffff70')
    dot(x + 17, y - 18, 22, '#ffffff70')
  }
  const w = 920 / s.lanes.length
  rect(0, 548, 960, 52, 0, '#61496a')
  s.lanes.forEach((v, i) => {
    const mid = 20 + w * (i + 0.5),
      k = Math.min(1.84, (w - 22) / 200)
    const bh = Math.min(36, 410 / v.blocks.length)
    rect(mid - w / 2 + 9, 27, w - 18, 516, 14, '#ffffff33', 2, glow)
    const block = ({ x, w }: { x: number; w: number }, y: number, color: string) => {
      const left = mid + (x - 100) * k
      rect(left, y, w * k, bh, 4, color, Math.min(3, bh / 4))
      rect(left + 2, y + 2, Math.max(1, w * k - 4), bh / 5, 3, '#ffffff66')
    }
    v.blocks.forEach((b, j) => block(b, 548 - bh * (j + 1), j === 0 ? '#736889' : palette[i]))
    if (v.alive) {
      block(v.moving, 528 - bh * (v.blocks.length + 1), palette[i])
      if (v.perfect) tag(mid, 61, 'Точно!', '#ffde51')
    } else tag(mid, 61, 'Промах')
    txt(i + 1 + '   •   ' + v.score, mid, 577, 24, white)
  })
}
function fishing(s: State<'fish'>, ms: number) {
  bg('#23b6c8', '#1783ac')
  ripples(ms, '#ffffff47')
  for (let i = 0; i < 12; i++) {
    const x = ((ms * 0.018 + i * 167) % 1150) - 85,
      y = 40 + ((i * 217) % 530)
    local(x, y, 0.6, 0.01, () => {
      c.globalAlpha = 0.12
      fish()
    })
  }
  s.rods.forEach(({ x, y, phase, last, delta }, i) => {
    const bite = phase === 'bite',
      ready = phase === 'ready',
      result = phase === 'result'
    const label = ready
      ? 'Забрось!'
      : result
        ? last + (delta ? ' +' + delta : '')
        : bite
          ? 'Подсекай!'
          : 'Жди…'
    const off = phase === 'nibble' ? Math.sin(ms * 0.04) * 8 : Math.sin(ms * 0.004) * 2
    oval(x, y, 105, 56, '#104e842b', 3, glow)
    if (result && delta) local(x, y - 12, 0.92, -0.23, fish)
    else if (!ready && !result) {
      oval(x, y + 5, 57 + off, 21, glow, 4, white)
      if (bite) oval(x, y, 91, 37, '', 5, '#ffdf45')
      local(x, bite ? y + 7 : y - 18 + off, bite ? 0.52 : 1, off * 0.045, () => {
        rect(-4, -41, 8, 66, 2, '#ffdd45', 3)
        oval(0, 0, 19, 26, palette[i], 4)
        rect(-18, -5, 36, 13, 3, white)
      })
    } else local(x, y, 0.95, 0, () => pawn(i))
    tag(x, y - 78, i + 1 + '  ·  ' + label, bite ? '#ffdf4f' : palette[i], 218)
  })
}
const renderers = {
  ice,
  football,
  paint,
  gold: mine,
  space: mine,
  maze,
  lava,
  bomb,
  heat,
  reaction,
  tower,
  fish: fishing,
} satisfies {
  [K in Id]: (scene: State<K>, ms: number) => void
}
export function render<I extends Id>(canvas: HTMLCanvasElement, f: Frame<I>, scale = 1.5) {
  use(canvas, 960, 600, scale)
  const draw = renderers[f.id] as (scene: State<I>, ms: number) => void
  draw(f.scene, f.ms)
}
