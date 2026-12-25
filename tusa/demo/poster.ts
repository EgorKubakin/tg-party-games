import { ids, type Id } from '../packages/games/src/index.ts'
import {
  c,
  use,
  rect,
  dot,
  oval,
  ink,
  white,
  path,
  star,
  face,
  grad,
  local,
  line,
  coin,
  ball,
  fish,
  boom,
  gem,
  ship,
  penguin,
  car,
  palette,
} from './draw.ts'

const tones = [
  ['#8cddff', '#d7f8ff'],
  ['#ffb742', '#ffe59a'],
  ['#ff977e', '#ffcc92'],
  ['#c8a9ff', '#ebd9ff'],
  ['#79e5ca', '#c0f7df'],
  ['#615ac5', '#ada3ff'],
  ['#ffe25e', '#fff3b3'],
  ['#86c7ff', '#c5f3ff'],
  ['#ff7967', '#ffba7d'],
  ['#5edcec', '#b5fcf1'],
  ['#84e690', '#d6ff94'],
  ['#b59bfd', '#e5d6ff'],
]
export const categories = [
  'На выбывание',
  'Сбор монет',
  'Гонка',
  'На выбывание',
  'Стратегия',
  'Сбор кристаллов',
  'На скорость',
  'Точность',
  'На выбывание',
  'На реакцию',
  'Спорт',
  'Гонка',
]
export const tone = (id: Id) => tones[ids.indexOf(id)]
function cloud(x: number, y: number, k: number) {
  local(x, y, k, 0, () => {
    path('M-100 0Q-112 -27 -74 -26Q-78 -60 -42 -56Q-4 -141 40 -56Q72 -64 77 -26Q114 -22 104 0Z', '#ffffffb5')
  })
}
function arctic() {
  cloud(-239, -91, 0.7)
  cloud(168, -122, 0.89)
  cloud(-596, -115, 0.58)
  path('M-940 103L-748 16L-628 49L-467 -32L-342 44L-280 20L-177 67L77 80L214 -63L389 97V260H-940Z', '#75c3ef')
  path('M-553 11L-467 -32L-371 28L-449 4L-472 12L-480 0Z M102 41L214 -63L307 30L210 -7L176 10L160 2Z', white)
  rect(-930, 93, 1350, 410, 0, '#2fafe5')
  path('M-950 108L-172 104L-48 54L129 55L328 115L327 178L139 320H-950Z', '#278fd3', 5, '#177eaf')
  path('M-280 90L-75 114L-16 95L121 120L253 117L253 166L119 203L-27 192L-204 245Z', '#6ed2ff', 5, '#177eaf')
  path('M-149 147L-53 145L-32 157L-29 193L-128 215Z M116 165L163 155L166 193L112 200Z', '#baf7ff')
  path(
    'M-999 81L-237 65L-64 38L100 50L280 91L241 129L71 168L-30 158L-116 183L-235 241L-975 283Z',
    grad(60, 217, '#f8ffff', '#96e2fe'),
    7,
    white,
  )
  path(
    'M-447 122L-218 96L-131 102L-216 115Z M-227 160L-102 135L63 129L-126 155Z M64 97L135 96L198 85L162 99Z',
    white,
  )
  oval(-33, 102, 115, 17, '#659adf80')
  path('M-46 109Q76 131 166 62M-17 127Q96 124 169 80', '', 5, '#9bdefb')
}
function roller() {
  path('M53 -29V-44H76V-1L0 19V48', '', 12)
  path('M53 -29V-44H76V-1L0 19V48', '', 5, white)
  rect(-14, 28, 28, 59, 12, '#ffc628', 6)
  rect(-76, -69, 135, 58, 16, '#ff577d', 6)
  path('M-66 -17v29q6 19 14 0v-21q8 -11 18 2v12q8 17 14 0v-23', '#ff577d', 5)
  rect(-59, -60, 86, 9, 5, '#ffb4c3')
  oval(46, -40, 14, 28, '#ea3865', 5)
  dot(46, -40, 6, white, 3)
}
function blocks() {
  for (let i = 0; i < 4; i++)
    local(
      (i % 2 ? 7 : -9) + (i === 3 ? 18 : 0),
      57 - i * 34 - (i === 3 ? 19 : 0),
      1,
      i === 3 ? 0.07 : 0,
      () => {
        rect(-61, -19, 122, 36, 7, palette[i], 5)
        rect(-56, -14, 112, 7, 3, '#ffffff8a')
        if (i === 2) local(0, -5, 0.68, 0, face)
      },
    )
}
function volcano() {
  path('M-83 72Q-61 54 -38 -28L33 -32Q67 54 88 72Z', '#625174', 6)
  path(
    'M-49 -1L-36 -30L34 -32L51 13Q44 21 29 5L26 30Q17 52 9 27Q1 -22 -12 7L-29 31Q-43 38 -34 4Q-33 -8 -49 -1',
    '#ff6329',
    5,
  )
  path(
    'M-15 -28Q-19 -58 -54 -76Q-28 -77 -10 -60Q-10 -81 5 -99Q15 -66 12 -51Q32 -80 62 -73Q25 -50 18 -28',
    '#ff5e1c',
    5,
  )
  path('M-3 -18L-9 -44L1 -40L4 -65L10 -30L1 -4Z', '#ffe83a')
  dot(-60, -49, 7, '#ffdf23', 4)
  dot(44, -90, 7, '#ffdf23', 4)
}
function labyrinth() {
  rect(-77, -74, 154, 148, 19, '#7756e4', 6)
  const d = 'M-14 -53H56V-4H34M-36 -53H-55V28H-27V5M-29 -31H0M55 23V52H-54M-1 48V27'
  path(d, '', 15, ink)
  path(d, '', 9, white)
  star(6, -2, 31, '#ffda38', 5, -0.1)
}
function mascot(id: Id, small: boolean) {
  switch (id) {
    case 'ice':
      if (!small) local(128, -69, 0.78, 0.42, () => penguin(0, true))
      local(small ? 0 : -51, small ? -1 : -1, small ? 1.06 : 1.28, -0.25, () => penguin(1))
      break
    case 'gold':
      if (!small) {
        local(-125, 47, 0.65, -0.4, coin)
        local(122, -64, 0.64, 0.34, coin)
      }
      local(0, 0, 1.35, -0.28, coin)
      break
    case 'heat':
      local(0, 0, 1.35, -0.38, () => car(1))
      break
    case 'bomb':
      local(-4, 7, 1.24, -0.26, boom)
      break
    case 'paint':
      local(0, 0, 1.1, -0.38, roller)
      break
    case 'space':
      if (!small) {
        local(109, 76, 0.78, 0.27, gem)
        local(-125, -100, 0.5, -0.3, gem)
      }
      local(-22, 12, 2.4, -0.65, () => ship(0))
      break
    case 'reaction':
      star(0, 8, 105, '#22b674', 7, 0.13)
      star(0, 0, 105, '#4ef194', 7, 0.13)
      path('M-20 -40L7 -73L14 -51', '', 8, '#d7ffba')
      local(-3, 0, 1.05, 0.13, face)
      break
    case 'tower':
      local(0, 5, 1.22, -0.1, blocks)
      break
    case 'lava':
      local(0, 15, 1.17, -0.07, volcano)
      break
    case 'fish':
      local(0, 0, 1.35, -0.29, fish)
      break
    case 'football':
      local(0, -5, 1.32, -0.37, ball)
      break
    case 'maze':
      local(0, 0, 1.12, -0.17, labyrinth)
      break
  }
}
export function poster(el: HTMLCanvasElement, id: Id, small = false) {
  const [a, b] = tone(id)
  const w = small ? 400 : 980,
    h = small ? 224 : Math.round((w * el.clientHeight) / (el.clientWidth || w)) || 440
  use(el, w, h, small ? 1.5 : 2)
  rect(0, 0, w, h, 0, grad(0, h, a, b))
  local(small ? 200 : 722, h * 0.5, small ? 1 : Math.min(1.13, h / 355), 0, () => {
    if (id === 'ice') arctic()
    else if (id === 'space') {
      for (let j = 0; j < 90; j++)
        dot(-657 + ((j * 197) % 995), -220 + ((j * 839) % 431), (j % 3) + 0.5, '#ffffffa6')
      dot(157, -118, 41, '#f497c0')
      oval(157, -118, 67, 13, '', 7, '#ffdac5', -0.4)
    } else if (id === 'heat') {
      path('M-800 212L290 -194V-33L-800 443Z', '#62617e')
      for (let j = 0; j < 9; j++) line(245 - j * 108, -98 + j * 40, 187 - j * 108, -77 + j * 40, 6, white)
      for (let j = 0; j < 4; j++) line(-207, 54 + j * 16, -65, j * 16, 6, '#ffe97b')
    } else if (id === 'football') {
      local(0, 0, 1, -0.22, () => {
        for (let j = 0; j < 13; j++) rect(-820 + j * 100, -280, 50, 550, 0, '#39aa733d')
        dot(0, 0, 125, '', 7, white)
        line(0, -280, 0, 280, 7, white)
      })
    } else if (id === 'fish') {
      for (let j = 0; j < 18; j++) oval(-310 + ((j * 107) % 610), -100 + ((j * 86) % 255), 45, 7, '#ffffff45')
      for (let j = 0; j < 4; j++) dot(126 + 20 * Math.sin(j), 25 - j * 32, 7 + j * 2, '#ffffff58', 3, white)
    } else if (id === 'maze' || id === 'paint') {
      for (let y = -6; y <= 6; y++)
        for (let x = -15; x <= 7; x++) rect(x * 49, y * 49, 46, 46, 8, '#ffffff36')
      if (id === 'paint') {
        path('M-240 90L82 -40', '', 72, '#ff7399')
        dot(-131, -5, 13, '#ff7399')
        dot(-71, -97, 9, '#ff7399')
      }
    } else {
      cloud(-197, -65, 0.72)
      cloud(168, -13, 0.8)
      for (let j = 0; j < 19; j++) local(0, 0, 1, j * 0.331, () => path('M0 0L-23 440H31Z', '#ffffff27'))
      if (id === 'lava') rect(-600, 76, 1000, 145, 0, '#ff5327')
      oval(5, 93, 113, 11, '#4321482b')
    }
    const sparks = [
      [-135, -76, 15],
      [123, 48, 20],
      [-162, 52, 10],
      [107, -83, 9],
      [-106, 8, 6],
      [162, -16, 11],
    ]
    for (const [x, y, r] of sparks) star(x * (small ? 1 : 1.2), y * (small ? 1 : 1.45), r, white, 0, 0.15, 4)
    mascot(id, small)
    if (!small) {
      star(149, 100, 22, '#ffdf42', 4, 0.1, 4)
      star(-189, -132, 18, '#ffdf42', 4, 0.15, 4)
      star(196, 77, 12, white, 0, 0.12, 4)
    }
  })
  if (!small) {
    const g = c.createLinearGradient(0, 0, w * 0.65, 0)
    g.addColorStop(0, b)
    g.addColorStop(0.59, b + 'f9')
    g.addColorStop(1, b + '00')
    rect(0, 0, w, h, 0, g)
  }
}
