import {
  withContext, c, rect, oval, dot, path, grad, star, txt, local, line,
  ink, white, palette, dark, penguin, coin, car, boom, ship, gem,
} from '../../tusa/demo/draw.ts'
import type { OneButtonScene } from './one-button-model.ts'

type Scene = OneButtonScene
const back = (a: string, b: string) => rect(0, 0, 960, 600, 0, grad(0, 600, a, b))
const color = (seat: number) => palette[seat] ?? palette[0]!
const accent = (seat: number) => dark[seat] ?? dark[0]!
const own = (s: Scene, seat: number) => s.players?.[seat]
const position = (s: Scene, seat: number) => own(s, seat)?.progress ?? s.progress ?? 0
const status = (s: Scene, seat: number) => own(s, seat)?.status ?? ''
const spark = (x: number, y: number, size: number, col = '#fff494') => star(x, y, size, col, 0, 0, 4)
const wave = (ms: number, period: number, offset = 0) => Math.sin(ms / period + offset)
const spread = (n: number) => Array.from({ length: n }, (_, j) => 480 + (j - (n - 1) / 2) * (n === 2 ? 270 : 185))

function badge(x: number, y: number, value: string, fill: string, width: number) {
  rect(x - width / 2, y - 25, width, 54, 22, '#15162b45')
  rect(x - width / 2, y - 28, width, 51, 21, fill, 4)
  txt(value, x, y - 1, 28, ink, 1000, width - 18)
}

function pawn(seat: number) {
  oval(-25, 30, 21, 12, accent(seat), 5)
  oval(25, 30, 21, 12, accent(seat), 5)
  rect(-44, -44, 88, 78, 35, color(seat), 6)
  rect(-34, -26, 68, 43, 19, '#f7ffff', 4)
  oval(-14, -4, 6, 8, ink)
  oval(14, -4, 6, 8, ink)
  line(-16, -35, 4, -35, 4, '#ffffffae')
}

function ice(s: Scene, self: number, ms: number, held: boolean) {
  const cracks = s.tone === 'go'
  back('#4dc9f0', '#208aca')
  for (let i = 0; i < 36; i++) {
    const x = (113 * i) % 970, y = (213 * i) % 620
    oval(x + 10 * wave(ms, 720, i), y, 14 + i % 5 * 5, 3, '#c6f7ff66')
  }
  for (let i = 0; i < 13; i++) {
    const x = (149 * i) % 970, y = (241 * i + 35) % 605
    local(x, y + 4 * wave(ms, 510, i), .7 + i % 3 * .22, i * .29, () => {
      path('M-34 -12L-7 -26L32 -13L35 11L-12 22L-39 6Z', '#76d3f5', 3, '#2996c7')
      path('M-34 -12L-7 -26L32 -13L23 4L-12 10L-39 0Z', '#e7ffff')
    })
  }
  local(cracks ? 4 * wave(ms, 27) : 0, 0, 1, 0, () => {
    oval(480, 321, 415, 211, '#1265a366')
    oval(480, 305, 408, 208, '#61b5de', 7, '#136da7')
    oval(480, 285, 408, 206, grad(70, 526, '#f1ffff', '#9be3ff'), 9, white)
    c.save()
    c.clip()
    for (let i = 0; i < 12; i++) {
      const t = i * Math.PI / 6
      local(480 + Math.cos(t) * 389, 285 + Math.sin(t) * 193, cracks ? 1.65 : .69, t, () => {
        path('M7 0L-34 7L-29 -13L-74 -23L-107 -12M-29 -13L-44 -40M-74 -23L-69 1L-101 18',
          '', cracks ? 5 : 3, cracks ? '#1d84ba' : '#6dc2e790')
        if (cracks) path('M7 4L-34 11L-31 -8L-76 -18L-105 -7', '', 3, '#f5ffff')
      })
    }
    if (cracks) {
      path('M391 82L414 192L459 213L426 283L486 313L469 371L549 416L564 477M426 283L364 324L303 311M469 371L414 403L352 387M486 313L561 272L607 292L669 260',
        '', 7, '#288cbe')
      path('M397 80L418 190L463 212L432 281L491 311L475 370L554 412L570 479', '', 3, white)
    }
    for (let i = 0; i < 9; i++) {
      const x = 132 + i * 311 % 734, y = 124 + i * 217 % 345
      line(x - 31, y + 11, x + 24, y - 11, 5, '#ffffff9e')
      if (!cracks) spark(x - 17, y - 7, 9 + 2 * wave(ms, 280, i), white)
    }
    c.restore()
    spread(s.players?.length ?? 0).forEach((x, i) => {
      const mine = self === i
      const braces = cracks && (mine ? held : status(s, i).includes('крепко держишься'))
      const y = 291 + Math.abs(x - 480) * .14
      oval(x, y + 57, 57, 15, '#1c73a64f')
      if (mine) oval(x, y + 52, 69, 20, '#ffffff62', 4, color(i))
      const tilt = cracks ? wave(ms, 49, i) * (braces ? .035 : .16) : wave(ms, 480, i) * .07
      local(x, y + (braces ? 15 : -3 * wave(ms, 320, i)), mine ? .87 : .75, tilt, () => {
        if (braces) c.scale(1.09, .81)
        penguin(i, braces)
      })
      badge(x, y + 106, mine ? 'ВЫ' : String(i + 1), color(i), mine ? 79 : 53)
    })
  })
}

function gold(s: Scene, self: number, ms: number) {
  // Coins in the five slots are the server-confirmed contents of this player's bag.
  const coins = Math.round(position(s, self) * 5)
  const full = coins === 5, banked = status(s, self).includes('мешок сдан')
  back('#ffdb9e', '#e39855')
  path('M0 50Q137 105 205 72Q320 -12 436 72Q530 131 624 55Q790 -26 960 82V0H0Z', '#e7a572')
  path('M0 438Q157 366 271 427Q400 492 549 416Q710 351 960 467V600H0Z', '#e6a467')
  for (let i = 0; i < 48; i++) {
    const x = i * 233 % 956, y = i * 117 % 596
    oval(x, y, 5 + i % 11, 3 + i % 4, '#b36e3c3b')
    oval(x + 11, y - 6, 5, 3, '#fff3b878')
  }
  for (const [x, y, flip] of [[121, 370, -1], [821, 369, 1]] as const) {
    local(x, y, 1, flip * .13, () => {
      path('M-62 40L-93 1L-62 -54L-18 -55L15 -89L57 -57L93 15L70 40Z', '#ba7d68', 5, '#a35f48')
      path('M-62 -54L-19 -54L-35 -22L-91 1Z M15 -89L55 -57L23 -46L-18 -54Z M57 -57L90 13L46 4L23 -46Z',
        '#ecb18c')
      path('M-62 35L-25 27L-14 -4L13 5L37 -17', '', 4, '#aa6555')
    })
  }
  oval(480, 485, 260, 50, '#a96a4055')
  const lift = full ? 4 * wave(ms, 75) : banked ? -12 : 0
  local(480, 292 + lift, 1, full ? .025 * wave(ms, 94) : 0, () => {
    path('M-106 -100Q-170 -36 -158 77Q-155 156 0 157Q149 154 158 78Q172 -27 105 -100Z',
      grad(-100, 145, '#ffd68a', '#b86c39'), 7, '#683947')
    path('M-114 -100L-143 -163L-70 -148L-23 -168L12 -145L75 -166L135 -145L108 -101Z',
      '#f2b56a', 7, '#683947')
    path('M-108 -103Q-35 -121 0 -105Q53 -118 108 -103', '', 11, '#6d4a47')
    path('M99 -101Q153 -137 147 -94Q136 -67 103 -101Q158 -53 174 -58M105 -102L143 -59', '', 6, '#784f46')
    path('M-122 -59Q-149 -13 -134 37 M-125 61Q-129 87 -112 101', '', 8, '#ffe6ad')
    dot(0, 26, 70, full ? '#fff1aa' : '#d2783a', 5, '#9d5135')
    star(0, 26, 51, full ? '#fdac23' : '#ffe07b', 5, .15)
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 79, y = 137
      dot(x, y, 32, '#7b473bb0', 3, '#623944')
      if (i < coins) local(x, y - 6, .48, .07 * wave(ms, 400, i), coin)
      else dot(x, y, 23, '', 3, '#ffdc9b70')
    }
    if (full || banked) {
      for (let i = 0; i < 9; i++) {
        const a = i * Math.PI * 2 / 9
        spark(Math.cos(a) * 218, 9 + Math.sin(a) * 170, 12 + 6 * wave(ms, 125, i), '#fff3a7')
      }
    }
  })
  badge(480, 534, banked ? '+5 В КОПИЛКУ' : full ? 'ПАУЗА' : coins + ' / 5', full || banked ? '#ffe367' : '#fff1ce', banked ? 278 : 176)
}

function heat(s: Scene, self: number, ms: number, held: boolean) {
  const v = position(s, self), cooling = status(s, self) === 'Охлаждение'
  const throttle = held && !cooling
  const warm = s.target?.[0] ?? .5, high = s.target?.[1] ?? .85
  const tint = v >= high ? '#ff696c' : v >= warm ? '#ffe181' : '#89f2db'
  back('#393951', '#211e35')
  for (let j = 0; j < 20; j++) {
    const x = j * 48
    rect(x, 24, 48, 23, 0, j % 2 ? '#f6f7ff' : '#ff6470')
    rect(x, 553, 48, 23, 0, j % 2 ? '#ff6470' : '#f6f7ff')
  }
  rect(0, 51, 960, 496, 0, grad(51, 548, '#4d4b68', '#3d3a56'))
  for (const y of [145, 395]) {
    const scroll = throttle ? ms / 3.1 % 106 : 0
    for (let j = -1; j < 11; j++) line(j * 106 - scroll, y, j * 106 + 57 - scroll, y, 7, '#d6d6ef55')
  }
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 3; i++)
      rect(830 + i * 24, 171 + j * 24, 24, 24, 0, (i + j) % 2 ? '#d9dbec95' : '#1f203a95')
  const x = 380, y = 270
  oval(x + 12, y + 46, 209, 59, '#1e1e3282')
  local(x, y + (throttle ? wave(ms, 27) * 4 : 0), 2.2, 0, () => {
    if (throttle) for (const side of [-1, 1]) {
      const length = 30 + 16 * wave(ms, 36, side)
      local(-82, side * 16, 1, 0, () => path('M0 -8Q-' + length + ' -14 -' + (length + 23) + ' 0Q-' + length + ' 14 0 8Z',
        grad(-9, 9, '#fff0a0', '#ff7756'), 3, '#8a3c56'))
    }
    car(Math.max(0, self))
  })
  if (cooling || v >= high) {
    for (let j = 0; j < 5; j++) {
      const rise = (ms / 24 + j * 17) % 74
      oval(x + 88 + j * 8 + wave(ms, 245, j) * 15, y - 64 - rise,
        9 + rise / 2, 7 + rise / 3, cooling ? '#d0eff663' : '#ffd28375')
    }
  }

  // This is the engine-temperature gauge, not speed or distance.
  dot(706, 300, 103, '#27203967')
  dot(706, 281, 103, '#aba7c3', 7)
  dot(706, 281, 91, '#25263d', 5, '#efeff9')
  const a = (p: number) => Math.PI * (.75 + 1.5 * p)
  for (const [left, right, shade] of [[0, warm, '#82dfc6'], [warm, high, '#f8d36a'], [high, 1, '#ff686e']] as const) {
    c.beginPath()
    c.arc(706, 281, 71, a(left), a(right))
    c.lineWidth = 12
    c.strokeStyle = shade
    c.stroke()
  }
  line(706, 281, 706 + 59 * Math.cos(a(v)), 281 + 59 * Math.sin(a(v)), 8, white)
  dot(706, 281, 11, tint, 4)
  txt(Math.round(v * 100) + '%', 706, 325, 29, white)
  badge(480, 478, cooling ? 'ОХЛАЖДЕНИЕ' : v >= high ? 'ОТПУСТИ ГАЗ' : 'НАГРЕВ ДВИГАТЕЛЯ', tint, cooling ? 270 : 336)
}

function bomb(s: Scene, self: number, ms: number) {
  const players = s.players ?? []
  const holder = players.findIndex(p => p.status === 'У тебя бомба!')
  const burst = players.findIndex(p => p.status?.startsWith('Бах!'))
  back('#4d3272', '#2a1c50')
  rect(48, 48, 864, 500, 35, '#a77cdf', 7)
  rect(62, 62, 836, 472, 25, grad(58, 534, '#845fc1', '#5a3d92'), 5, '#e1c4ff')
  for (let row = 0; row < 7; row++)
    for (let j = 0; j < 14; j++) {
      rect(76 + j * 58, 79 + row * 63, 53, 55, 9, (j + row) % 2 ? '#ffffff10' : '#20173b13')
      dot(100 + j * 58, 103 + row * 63, 3, '#e3b6ff45')
    }
  for (let i = 0; i < 6; i++)
    star(25 + i % 2 * 910, 120 + Math.floor(i / 2) * 176, 12, '#ffc94c', 0, 0, 4)
  const xs = spread(players.length)
  xs.forEach((x, i) => {
    const active = i === holder, mine = i === self
    const y = 335
    if (i < xs.length - 1) {
      const middle = (x + xs[i + 1]!) / 2
      local(middle, y + 43, 1, 0, () => path('M-25 -5H11L3 -15L27 0L3 15L11 5H-25Z', '#d2adff79'))
    }
    oval(x, y + 56, 73, 24, '#35225e88')
    oval(x, y + 46, 67, 24, active ? '#fba578' : accent(i), 5, active ? '#ffdf88' : '#473269')
    if (active) {
      dot(x, y - 14, 83 + 4 * wave(ms, 141), '#ff6a5142', 4, '#ffaf79')
      const fuseX = 12 + 3 * wave(ms, 65)
      local(x, y - 122 + wave(ms, 131) * 6, 1.04, wave(ms, 160) * .08, boom)
      spark(x + 62 + fuseX, y - 196, 16 + 5 * wave(ms, 57), '#fff3b2')
    }
    if (burst === i) {
      star(x, y - 75, 96, '#ff966e', 6, wave(ms, 200) * .2, 10)
      txt('БАХ!', x, y - 97, 40, '#38214a', 1000)
    }
    local(x, y, 1.18, active ? .06 * wave(ms, 67) : 0, () => pawn(i))
    badge(x, y + 101, mine ? 'ВЫ' : String(i + 1), mine ? '#f9f4ff' : color(i), mine ? 78 : 56)
    if (active) dot(x, y + 146, 8, '#ffe47b', 3, '#ae547c')
  })
}

function paint(s: Scene, self: number, ms: number) {
  const p = s.progress ?? 0
  const [lo, hi] = s.target ?? [.26, .78]
  const lit = s.tone === 'go'
  const result = status(s, self)
  const hit = result.startsWith('+')
  const tone = color(self)
  back('#d6d7f6', '#9c9fc7')
  for (let i = 0; i < 120; i++) {
    const col = i % 15, row = Math.floor(i / 15)
    rect(col * 64 + 2, row * 75 + 2, 60, 71, 8,
      (col + row) % 4 === 1 ? '#e2e4ff' : (col + row) % 3 === 0 ? '#f8f6ff' : '#efeeff')
  }
  const x = (f: number) => 117 + 726 * f
  const lower = x(lo), upper = x(hi)
  rect(86, 204, 788, 212, 36, '#27234445')
  rect(86, 185, 788, 213, 36, '#403b63', 6)
  rect(103, 207, 754, 166, 25, '#2b2947', 4, '#857bb4')
  for (let j = 0; j < 27; j++)
    line(112 + j * 28, 268, 112 + j * 28, 287, 3, '#776f9db0')
  rect(lower, 217, upper - lower, 147, 18, lit ? grad(217, 363, '#f4ffa6', '#b4e56f') : '#746c9e',
    4, lit ? '#ffffdb' : '#afa8cd')
  for (let j = 1; j < 4; j++)
    line(lower + (upper - lower) * j / 4, 231, lower + (upper - lower) * j / 4, 354, 4, lit ? '#dbf787' : '#aea4c985')

  // The paint drop travels through the lit zone once per beat.
  const center = x(p), bounce = lit ? 9 * wave(ms, 83) : 3 * wave(ms, 130)
  if (hit && lit) {
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4
      oval(center + Math.cos(a) * (58 + j % 3 * 9), 285 + Math.sin(a) * 56, 15 - j % 3 * 3, 10, tone, 2, ink, a)
      spark(center + 77 * Math.cos(a), 285 + 71 * Math.sin(a), 11 + 3 * wave(ms, 70, j), white)
    }
  }
  oval(center, 331, 42, 13, '#1a1b364f')
  local(center, 278 + bounce, 1, 0, () => {
    path('M0 -52Q-16 -23 -40 2C-70 55 65 65 44 5Q37 -12 0 -52Z',
      grad(-41, 43, '#f9fbff', tone), 6)
    path('M-9 -28Q-24 -13 -31 5', '', 7, white)
    oval(-12, 14, 5, 7, ink)
    oval(15, 14, 5, 7, ink)
    path('M-6 28Q2 35 10 26', '', 4)
  })
  const beat = /([1-3])\/3/.exec(s.cue)?.[1]
  for (let i = 0; i < 3; i++) {
    const pad = 480 + (i - 1) * 104
    const active = lit && beat === String(i + 1)
    rect(pad - 40, 442, 80, 68, 18, '#7e74b7')
    rect(pad - 40, 432, 80, 68, 18, active ? tone : '#fff4ff', 5)
    txt(i + 1, pad, 467, 33, ink)
  }
}

function space(s: Scene, self: number, ms: number) {
  const f = s.progress ?? 0
  const [lo, hi] = s.target ?? [.34, .69]
  const lock = s.tone === 'go', docked = status(s, self).startsWith('+2')
  const x = (v: number) => 112 + 736 * v
  const left = x(lo), right = x(hi), mid = (left + right) / 2
  back('#1d224f', '#4b388d')
  oval(58, 562, 236, 199, '#2d417e', 6, '#8799ed75')
  oval(-28, 593, 207, 199, '#385c96')
  path('M0 531Q111 504 190 527Q221 541 234 568Q95 553 0 593Z', '#6882bb')
  for (let i = 0; i < 77; i++) {
    const x = i * 2911 % 952, y = i * 133 % 600
    dot(x, y, i % 3 + 1, (i % 7 === 0) ? '#f5f4fe' : '#e5e6ff88')
  }
  for (const [x, y, scale] of [[131, 118, 1.17], [799, 482, .93], [833, 100, .75]] as const) {
    local(x, y + 6 * wave(ms, 540, x), scale, x * .014, () => {
      path('M-52 -16L-25 -42L20 -48L52 -20L56 17L22 49L-28 43L-53 16Z',
        grad(-51, 52, '#c8bfea', '#615794'), 5)
      oval(14, -13, 16, 12, '#6a6499', 3, '#ded5ff70')
      oval(-25, 13, 13, 9, '#766da9', 3, '#ded5ff70')
    })
  }
  local(722, 117, .26, wave(ms, 260) * .13, gem)
  local(224, 445, .29, wave(ms, 360) * .09, gem)

  // The highlighted hangar spans exactly the authoritative docking window.
  rect(left - 20, 109, right - left + 40, 350, 50, '#b8a8ff35', 8, '#8c7cce')
  rect(left, 134, right - left, 298, 37,
    lock ? grad(134, 432, '#4aa9a2', '#29375f') : grad(134, 432, '#56528a', '#2b2c55'), 6, lock ? '#b7ffca' : '#9d90cd')
  for (let j = 0; j < 7; j++) {
    const xx = left + 31 + (right - left - 62) * j / 6
    rect(xx - 8, 151, 16, 29, 6, lock ? '#c8ffb7' : '#ae9dde')
    rect(xx - 8, 387, 16, 29, 6, lock ? '#c8ffb7' : '#ae9dde')
  }
  oval(mid, 278, 69, 40, '', 5, lock ? '#dbffcf' : '#afa0dba0')
  line(mid - 53, 278, mid + 53, 278, 3, '#e0edff82')
  for (let j = 0; j < 14; j++) line(88 + j * 58, 318, 106 + j * 58, 318, 3, '#ced6fb52')
  if (docked) oval(mid, 281, 104 + 7 * wave(ms, 98), 62, '', 7, '#d4ffbd')
  local(x(f), 277 + 4 * wave(ms, 414), 1.66, 0, () => ship(Math.max(0, self)))
  if (lock) {
    spark(left + 17, 211, 15 + 3 * wave(ms, 110), '#dcffd4')
    spark(right - 16, 358, 17 + 3 * wave(ms, 110, 2), '#dcffd4')
  }
}

const games: Readonly<Record<string, (s: Scene, i: number, t: number, held: boolean) => void>> = {
  ice, gold, heat, bomb, paint, space,
}

/** PartyDash's original illustrated arenas, driven by the one-button server scene. */
export function drawVisualA(
  ctx: CanvasRenderingContext2D, id: string, scene: OneButtonScene, selfIndex: number, nowMs: number,
  held = false, reducedMotion = false,
): boolean {
  if (!Object.hasOwn(games, id)) return false
  ctx.save()
  try {
    ctx.lineJoin = ctx.lineCap = 'round'
    withContext(ctx, () => games[id]!(scene, selfIndex, reducedMotion ? 0 : nowMs, held))
    return true
  } finally { ctx.restore() }
}
