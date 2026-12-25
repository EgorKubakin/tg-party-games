import {
  ball, c, dark, dot, fish, grad, ink, line, local, oval, palette, path, rect, star, txt, white, withContext,
} from '../../tusa/demo/draw.ts'
import type { OneButtonScene as OneButtonVisual } from './one-button-model.ts'

const W = 960
const H = 600
const tau = Math.PI * 2
const gold = '#ffdb55'
const cream = '#fff4d5'
const mint = '#5bf39e'
const pale = '#ffffff6e'
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const mod = (v: number, n: number) => (v % n + n) % n
const color = (seat: number) => palette[seat >= 0 && seat < 4 ? seat : 0]!
const shade = (seat: number) => dark[seat >= 0 && seat < 4 ? seat : 0]!
const bg = (a: string, b: string) => rect(0, 0, W, H, 0, grad(0, H, a, b))
const own = (cue: OneButtonVisual, index: number) => cue.players?.[index]
const feedback = new WeakMap<CanvasRenderingContext2D, { id: string; status: string; since: number; now: number }>()

function age(id: string, status: string, now: number) {
  const prior = feedback.get(c)
  const since = prior?.id === id && prior.status === status && now >= prior.now ? prior.since : now
  feedback.set(c, { id, status, since, now })
  return now - since
}

function sparkles(x: number, y: number, fill: string, n = 5, spread = 45) {
  for (let i = 0; i < n; i++) {
    const a = i * tau / n
    star(x + Math.cos(a) * spread, y + Math.sin(a) * spread, i % 2 ? 10 : 15, fill, 0, a, 4)
  }
}

function pawn(seat: number, swing = 0, shoulders = false) {
  const col = color(seat), shadow = shade(seat)
  if (shoulders) {
    oval(-26, -5, 12, 8, col, 3)
    oval(26, -5, 12, 8, col, 3)
  }
  oval(-10 + swing, 15, 9, 8, shadow, 3)
  oval(10 - swing, 15, 9, 8, shadow, 3)
  rect(-19, -20, 38, 35, 15, col, 3)
  rect(-15, -12, 30, 19, 10, cream, 2.4)
  oval(-6, -3, 2.5, 4, ink)
  oval(6, -3, 2.5, 4, ink)
  line(-7, -16, 3, -16, 2.5, pale)
}

function reaction(scene: OneButtonVisual, seat: number, now: number, _held: boolean, still: boolean) {
  const active = scene.tone === 'go'
  const ready = scene.cue.startsWith('Красный')
  const status = own(scene, seat)?.status ?? ''
  bg(active ? '#2d947e' : '#6650b7', '#2a2049')
  // The purple stage and green star are visual callbacks to the original reaction room.
  for (let i = 0; i < 12; i++)
    local(480, 272, 1, i * tau / 12 + (still ? 0 : now / 26000), () => path('M0 0 L-31 690 H31 Z', '#ffffff0d'))
  path('M0 534L960 534V600H0Z', '#251e45')
  line(0, 536, 960, 536, 4, '#a995d575')
  for (let i = 0; i < 11; i++) line(i * 96 - 40, 600, 310 + i * 32, 538, 2, '#4d426f')
  rect(444, 392, 72, 152, 15, '#292843', 7)
  line(464, 422, 464, 512, 8, '#5e557c')
  oval(480, 543, 168, 30, '#1b1735')
  rect(362, 513, 236, 32, 10, '#40395e', 6)
  rect(239, 89, 482, 359, 54, '#201a3b', 8)
  rect(249, 86, 459, 343, 47, grad(82, 430, '#49416b', '#29253f'), 7, '#887bb2')
  for (const x of [376, 584]) {
    dot(x, 256, 91, '#161b33', 5)
    dot(x, 252, 77, '#1e233b', 6, '#80769b')
    if (x === 376 && ready) {
      dot(x, 252, 72, grad(183, 332, '#ffa48d', '#fb5f67'), 3, '#ffd2aa')
      rect(x - 35, 245, 70, 14, 7, '#782747')
    } else if (x === 584 && active) {
      dot(x, 252, 72, grad(183, 332, '#b8ff9b', '#2edb97'), 3, '#d0fff1')
      star(x, 253, 47, '#c5ffcf', 5, .08)
      sparkles(x, 252, '#d0ffba', 6, 112)
    } else {
      dot(x, 252, 48, x === 376 ? '#5d354e' : '#325b56')
      path(`M${x - 34} 224 q22 -22 52 -15`, '', 4, '#ffffff35')
    }
    for (const sy of [125, 389]) dot(x, sy, 6, '#8278a6', 2)
  }
  if (status.startsWith('+')) sparkles(480, 468, mint, 4, 22)
  else if (status) dot(480, 457, 12, '#ff817d', 4)
}

function tower(scene: OneButtonVisual, seat: number, now: number, held: boolean, still: boolean) {
  const self = own(scene, seat)
  const height = self?.progress ?? 0
  const blocks = Math.min(22, Math.max(0, self?.score ?? 0))
  const status = self?.status ?? ''
  const target = scene.target
  const inZone = target !== undefined && height >= target[0] && height <= target[1]
  const x = 340, blockY = 468 - height * 329
  const col = color(seat)
  bg('#85c6fc', '#fff0bd')
  for (let i = 0; i < 6; i++) {
    const drift = mod(i * 233 + (still ? 0 : now / 240), 1100) - 74
    const y = 104 + i % 3 * 91
    oval(drift, y, 62, 16, '#fff8e0a0')
    oval(drift + 13, y - 10, 28, 19, '#fff9e8bb')
    oval(drift + 35, y + 1, 33, 13, '#fff8e0a0')
  }
  for (let i = 0; i < 11; i++) {
    const h = 52 + mod(i * 41, 101)
    rect(i * 94, 550 - h, 85, h, 3, i % 2 ? '#9a99ba' : '#aba8c1')
    for (let j = 0; j < 3; j++) rect(i * 94 + 14 + j * 20, 563 - h, 9, 22, 2, '#ece4b5')
  }
  rect(0, 544, 960, 56, 0, '#66516f')
  rect(0, 544, 960, 15, 0, '#9382a1')
  // The green scaffold slot has exactly the same bounds as the server's lift target.
  rect(x - 100, 133, 220, 363, 17, '#eef7fb4f', 4, white)
  if (target) {
    const top = 468 - target[1] * 329
    const h = (target[1] - target[0]) * 329
    rect(x - 99, top, 218, h, 12, inZone ? '#adffa3' : '#90e8a06a', 5, '#176557')
    c.save()
    c.setLineDash([12, 11])
    line(x - 95, top + h / 2, x + 110, top + h / 2, 4, '#176557')
    c.restore()
    path(`M${x + 112} ${top + h / 2 - 20} l-27 20 27 20 Z`, cream, 3)
  }
  rect(90, 75, 58, 466, 6, '#d59439', 6)
  for (let i = 0; i < 8; i++) {
    line(100, 103 + i * 51, 138, 150 + i * 51, 6, '#ffe174')
    line(138, 103 + i * 51, 100, 150 + i * 51, 6, '#ffe174')
  }
  rect(56, 502, 130, 41, 7, '#efa144', 6)
  rect(65, 72, 518, 45, 7, '#ffc24a', 6)
  for (let i = 0; i < 12; i++) line(75 + i * 42, 105, 94 + i * 42, 82, 5, '#9d6349')
  rect(x - 22, 94, 44, 34, 7, '#524358', 5)
  line(x, 129, x, blockY - 26, 6, '#46344e')
  path(`M${x} ${blockY - 30} q-18 17 -38 16 h76 q-20 1 -38 -16 Z`, '#f8cc4b', 3)
  box(x - 70, blockY - 14, 140, 38, inZone ? '#3dba7c' : col, held && !height)
  rect(554, 511, 302, 34, 6, '#625278', 5)
  const h = Math.min(36, 355 / Math.max(1, blocks))
  for (let i = 0; i < blocks; i++) {
    const center = 705 + (i % 3 - 1) * 11
    box(center - 98, 511 - (i + 1) * h, 196, h, i % 2 ? col : shade(seat))
  }
  if (status.startsWith('+')) sparkles(705, Math.max(118, 476 - h * blocks), '#ffe748')
}

function box(x: number, y: number, w: number, h: number, col: string, pressed = false) {
  rect(x, y, w, h, 5, col, 4, pressed ? '#fff7b2' : ink)
  rect(x + 5, y + 4, w - 10, Math.max(2, h / 5), 3, '#ffffff67')
  line(x + w * .74, y + h * .49, x + w - 12, y + h * .49, 3, '#ffffff50')
}

function lava(scene: OneButtonVisual, seat: number, now: number, held: boolean, still: boolean) {
  const p = scene.progress ?? 0
  const on = scene.tone === 'go'
  const status = own(scene, seat)?.status ?? ''
  const accepted = status.includes('перепрыгнул')
  const t = age('lava', status, now)
  const lift = accepted ? still ? 66 : 121 * Math.sin(Math.PI * clamp(t / 535)) : held && !status ? -8 : 0
  bg('#e46839', '#9d242c')
  // Layered basalt and glowing currents extend the original volcanic setting.
  path('M0 330L77 210L127 247L226 120L275 201L325 173L401 314L493 195L607 297L695 164L750 232L829 118L960 327V600H0Z', '#913346')
  path('M0 348L112 242L152 270L219 173L263 254L322 226L384 344L487 244L602 350L691 218L755 270L831 167L925 283L960 245V600H0Z', '#6c2b43')
  path('M789 230L829 169L861 206L836 197L809 204L816 212Z M176 235L219 174L237 208L224 199L198 214Z', '#ffa662')
  rect(0, 415, 960, 185, 0, grad(415, 600, '#ff9d32', '#e74637'))
  for (let i = 0; i < 18; i++) {
    const x = mod(i * 137 + (still ? 0 : now * (0.025 + i % 2 * .013)), 1030) - 25
    const y = 437 + i % 6 * 29
    oval(x, y, 14 + i % 4 * 13, 3 + i % 3, i % 2 ? '#fff175a5' : '#fe6b1dbd')
  }
  for (let i = 0; i < 12; i++) {
    const x = mod(i * 297 - (still ? 0 : now * .026), 975)
    const y = 70 + mod(i * 79 - (still ? 0 : now * .044), 400)
    dot(x, y, 3 + i % 4, '#ffc66dc7')
  }
  for (let i = 0; i < 8; i++) {
    const x = i * 136 - mod(p * 735, 136)
    path(`M${x} 403h132l-14 40-28-3-15 32-27-15-28 1Z`, '#443652', 4)
    rect(x, 383, 132, 32, 7, '#c5acc7', 5)
    line(x + 11, 391, x + 115, 391, 4, '#ffe1cc')
  }
  const bx = 781 - p * 735
  rect(bx - 50, 324, 100, 59, 7, on ? '#ffdd6c' : '#926983', 5)
  path(`M${bx - 48} 361l25-24 23 14 25-15 22 17M${bx + 10} 382l-7-10 10-13`, '', 5, '#523754')
  if (on) {
    oval(bx, 366, 66, 31, '', 5, '#ffe89b')
    txt('!', bx, 298, 60, cream, 1000)
  }
  const step = still ? 0 : Math.sin(now / 61)
  oval(330, 380, 49 - Math.max(lift, 0) * .18, 12, '#34203d99')
  local(330, 339 - lift + (lift > 0 ? 0 : step * 4), 2.15, -.20, () => pawn(seat, lift > 0 ? 0 : 7 * step))
  if (accepted && t < 560) sparkles(325, 322 - lift, cream, 4, 57)
}

function bobber(col: string) {
  rect(-4, -39, 8, 57, 3, gold, 3)
  oval(0, 0, 18, 25, col, 4)
  rect(-16, -6, 32, 11, 3, white)
}

function fishing(scene: OneButtonVisual, seat: number, now: number, held: boolean, still: boolean) {
  const self = own(scene, seat)
  const status = self?.status ?? ''
  const cast = self?.progress !== undefined
  const bite = self?.progress === 1
  const caught = status.startsWith('+')
  const elapsed = age('fish', status, now)
  const bob = still ? 0 : Math.sin(now / 155) * (bite ? 7 : 2)
  const x = 603, y = 324
  bg('#4ac0cf', '#217d9f')
  rect(0, 0, 960, 139, 0, grad(0, 155, '#9be6ef', '#dbf0cb'))
  dot(747, 61, 43, '#fff1aa')
  path('M0 118L67 83L146 102L198 70L276 122L344 96L433 128L519 103L575 124L661 95L768 123L862 82L960 108V148H0Z', '#61a58d')
  path('M0 138Q90 112 186 122Q279 130 379 133Q533 151 666 122Q853 101 960 131V149H0Z', '#8dc9a0')
  for (let i = 0; i < 20; i++) {
    const xx = mod(i * 193 + (still ? 0 : Math.sin(now / 620 + i) * 18), 1010) - 24
    const yy = 151 + i * 103 % 421
    oval(xx, yy, 17 + (i % 5) * 7, 2 + i % 2, '#d1fff269')
  }
  // Underwater silhouettes are scenery. Only the server can put a caught fish on the line.
  for (let i = 0; i < 4; i++) {
    const xx = mod(i * 281 + (still ? 0 : now / 56), 1130) - 80
    const yy = 246 + i * 83 % 290
    oval(xx, yy, 31, 11, '#185c826b', 0, ink, -.09)
    path(`M${xx - 23} ${yy} l-22 -13 3 21 Z`, '#185c826b')
  }
  path('M0 445L243 395L409 462L205 600H0Z', '#7b544d', 7)
  path('M0 439L243 384L407 446L176 574H0Z', '#ce925b', 7)
  path('M0 476l293-71M0 518l331-94M18 554l353-116M69 573l333-118', '', 5, '#8e6051')
  for (const [px, py] of [[35, 422], [212, 382], [351, 429]] as const) {
    rect(px, py - 23, 24, 78, 4, '#925d49', 4)
    oval(px + 12, py - 23, 12, 5, '#e1ab72', 3)
  }
  oval(202, 436, 61, 14, '#69433999')
  local(202, 396 + (held ? 5 : 0), 2.2, -.09, () => pawn(seat, 0, true))
  const lifted = caught || !cast
  const tipX = lifted ? 466 : 506, tipY = lifted ? 163 : 223
  path(`M229 393Q344 183 ${tipX} ${tipY}`, '', 11, ink)
  path(`M229 391Q344 183 ${tipX} ${tipY}`, '', 5, '#facc64')
  if (cast || caught) {
    const flight = caught ? still ? 1 : clamp(elapsed / 470) : 0
    const fx = x + (tipX - x) * flight
    const fy = y - Math.sin(Math.PI * flight / 2) * 125
    path(`M${tipX} ${tipY} Q${(tipX + fx) / 2 + 11} ${tipY + 27} ${fx} ${fy - 13 + bob}`, '', 2.5, '#fffbe3')
    if (caught) {
      local(fx, fy, .83, -.23, fish)
      sparkles(fx, fy, gold, 4, 81)
    } else {
      oval(x, y + 17, 58 + bob, 17, '', 4, '#d0fff6bc')
      if (bite) {
        oval(x, y + 13, 85 + bob, 31, '', 6, gold)
        oval(x, y + 13, 113 + bob, 45, '', 3, '#fff8b09c')
        txt('!', x + 119, y - 35, 59, cream)
        sparkles(x, y + 10, cream, 4, 47)
      }
      local(x, y + bob + (bite ? 13 : 0), bite ? 1.13 : 1, bob * .035, () => bobber(color(seat)))
    }
  } else {
    line(tipX, tipY, tipX + 13, tipY + 62, 2.5, '#fffbe3')
    local(tipX + 13, tipY + 70, .63, -.14, () => bobber(color(seat)))
  }
}

function football(scene: OneButtonVisual, seat: number, now: number, held: boolean, still: boolean) {
  const on = scene.tone === 'go'
  const p = scene.progress ?? 0
  const keeperX = 480 + Math.max(-218, Math.min(218, (p - .5) * 891))
  const status = own(scene, seat)?.status ?? ''
  const fired = status.includes(' · гол!') || status === 'Вратарь поймал'
  const hit = fired && status.startsWith('+')
  const elapsed = age('football', status, now)
  const shot = fired ? still ? 1 : clamp(elapsed / 370) : 0
  const teams = scene.players?.length === 4
  const shirt = teams && seat >= 0 ? seat % 2 : seat
  bg('#258765', '#196747')
  rect(0, 0, 960, 144, 0, grad(0, 148, '#22535a', '#366969'))
  for (let i = 0; i < 48; i++) {
    const x = i * 29 % 960, y = 64 + i * 17 % 67
    rect(x, y, 15, 7, 3, [cream, '#62a6d9', '#fb8b7b', '#8abf94'][i % 4]!)
  }
  line(0, 148, 960, 148, 12, white)
  path('M138 153H822L960 600H0Z', '#59bf65')
  for (let i = 0; i < 7; i++) {
    const y = 154 + i * 64, grow = i * 22, next = grow + 22
    path(`M${138 - grow} ${y}H${822 + grow}L${822 + next} ${y + 33}H${138 - next}Z`, '#4cb159')
  }
  path('M138 154H822L960 600H0Z M297 157L223 389H737L663 157 M386 167L359 250H601L574 167', '', 5, '#f5f8c7')
  oval(480, 389, 103, 53, '', 5, '#f5f8c7')
  rect(208, 73, 544, 207, 11, '#365b57', 8)
  for (let i = 1; i < 13; i++) line(209 + i * 42, 77, 209 + i * 42, 267, 3, '#ecf7d0a6')
  for (let i = 1; i < 6; i++) line(215, 72 + i * 33, 742, 72 + i * 33, 3, '#ecf7d0a6')
  rect(209, 77, 542, 190, 6, '', 11, white)
  oval(480, 313, 67, 25, on ? '#c1f79270' : '#f1a46b55', 4, on ? '#e5ffbd' : '#ffe0af')
  if (on) {
    path('M480 183l-16 13h8v27h16v-27h8Z', mint, 4, '#236850')
  }
  oval(keeperX, 272, 61, 16, '#24554691')
  local(keeperX, 232, 2.15, (p - .5) * .38, () => {
    path('M-17 1L-34 -8M17 1L34 -8', '', 8, '#ffd658')
    oval(-36, -10, 8, 7, cream, 3)
    oval(36, -10, 8, 7, cream, 3)
    pawn(2)
  })
  oval(402, 507, 49, 15, '#1b66568e')
  local(402, 466, 2.2, held ? .24 : .13, () => pawn(shirt))
  const finishX = hit ? 492 : keeperX
  const bx = 501 + (finishX - 501) * shot, by = 451 - shot * (hit ? 266 : 214)
  oval(bx, by + 35 * (1 - shot), 42 - shot * 21, 12 - shot * 7, '#28544788')
  local(bx, by, .56 - shot * .20, shot * 7, ball)
  if (hit && shot > .75) sparkles(bx, by, '#fff5a2', 6, 55)
}

function symbol(v: string | undefined, x: number, y: number, s: number, col: string) {
  if (v === '★') star(x, y, s, col, 4)
  if (v === '●') dot(x, y, s * .72, col, 4)
  if (v === '▲') path(`M${x} ${y - s}l${s * .9} ${s * 1.63}h${-1.8 * s}Z`, col, 4)
  if (v === '■') rect(x - s * .73, y - s * .73, s * 1.46, s * 1.46, 4, col, 4)
}

function maze(scene: OneButtonVisual, seat: number, now: number, held: boolean, still: boolean) {
  const mark = scene.detail?.trim().at(-1)
  const plate = scene.cue.trim().at(-1)
  const match = plate !== undefined && ['★', '●', '▲', '■'].includes(plate) && mark === plate
  const status = own(scene, seat)?.status ?? ''
  const success = status.startsWith('+')
  const trap = status.startsWith('Ловушка')
  bg('#544392', '#241c48')
  rect(19, 21, 922, 558, 15, grad(20, 584, '#c6b8ff', '#8a79c4'), 8)
  c.beginPath()
  for (let ix = 0; ix < 18; ix++) for (let iy = 0; iy < 10; iy++) {
    const x = 53 + ix * 50, y = 52 + iy * 55
    c.moveTo(x + 2.3, y)
    c.arc(x, y, 2.3, 0, tau)
  }
  c.fillStyle = '#624ea46e'
  c.fill()
  // Static passages set up the maze; only the centre door carries the server's current sign.
  const walls = 'M26 166H133V72H253V218H160V307H30 M307 25V115H377V181 M26 469H82V391H271V273H330V364 M94 576V524H216V471H322V563 M934 166H827V72H707V218H800V307H930 M653 25V115H583V181 M934 469H878V391H689V273H630V364 M866 576V524H744V471H638V563'
  path(walls, '', 20, '#302655')
  path(walls, '', 11, '#695bac')
  path('M326 393H634 M322 438H638 M350 489H614 M376 532H588 M401 578H559 M393 360L320 578 M567 360L640 578', '', 4, '#6755ac95')
  rect(324, 126, 312, 247, 25, '#7b65af', 7)
  rect(347, 147, 266, 218, 20, '#3a2a61', 9)
  const d = match ? '#54ba89' : '#7465aa'
  const gate = success ? '#1a7659' : trap ? '#ac3d58' : d
  path('M382 362V237Q382 163 480 163Q578 163 578 237V362Z', gate, 7)
  path('M398 354V239Q398 186 480 182Q562 186 562 239V354Z', '', 5, match ? '#bcffc7' : '#ad9cd7')
  rect(418, 213, 124, 101, 15, match ? '#d3ffc2' : '#d8caf5', 5)
  symbol(plate, 480, 266, 36, match ? '#318e62' : '#57408f')
  dot(548, 324, 7, gold, 3)
  line(395, 365, 565, 365, 6, match ? '#aef7b0' : '#4c3b75')
  if (match || trap) {
    for (const x of [337, 623]) {
      const col = trap ? '#ff8b87' : '#c8ffa1'
      dot(x, 230, 14, col, 4)
      dot(x, 227, 6, cream)
    }
  }
  if (success) sparkles(480, 267, '#fff894', 5, 96)
  oval(480, 477, 58, 17, '#41316877')
  local(480, 437 + (still ? 0 : Math.sin(now / 210) * 2) + (held ? 5 : 0), 2, 0, () => pawn(seat))
  rect(401, 501, 158, 70, 16, '#342856', 5)
  symbol(mark, 480, 536, 25, gold)
}

export function drawVisualB(
  ctx: CanvasRenderingContext2D, id: string, cue: OneButtonVisual, selfIndex: number, nowMs: number, held = false, reducedMotion = false,
): boolean {
  const draw = id === 'reaction' ? reaction : id === 'tower' ? tower : id === 'lava' ? lava :
    id === 'fish' ? fishing : id === 'football' ? football : id === 'maze' ? maze : undefined
  if (!draw) return false
  return withContext(ctx, () => {
    ctx.save()
    try {
      ctx.lineCap = ctx.lineJoin = 'round'
      draw(cue, selfIndex, nowMs, held, reducedMotion)
      return true
    } finally {
      ctx.restore()
    }
  })
}
