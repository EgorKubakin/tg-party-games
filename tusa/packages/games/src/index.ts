import { ids, idle } from './model.ts'
import type { Bot, Config, Control, Factory, Game, Id, Mode } from './model.ts'
import { ice, bomb, lava, football } from './arena.ts'
import { gold, paint, space, maze } from './explore.ts'
import { heat, reaction, tower, fish } from './timing.ts'
export { ids }
export type { Bot, Config, Control, Game, Id, Mode } from './model.ts'

const factories = {
  ice,
  gold,
  heat,
  bomb,
  paint,
  space,
  reaction,
  tower,
  lava,
  fish,
  football,
  maze,
} satisfies Record<Id, Factory>
export type State<I extends Id> = ReturnType<ReturnType<(typeof factories)[I]>['view']>
export const catalog = {
  ice: ['Ледяная арена', 'Вытолкни соперников с тающей льдины. Последний на льду побеждает!', 'Рывок', 0],
  gold: [
    'Золотая лихорадка',
    'Собирай монеты и неси их на свою базу. При столкновении золото рассыпается!',
    'Рывок',
    60,
  ],
  heat: ['Перегрев', 'Удерживай газ и отпускай для охлаждения. Доберись до финиша первым!', 'Газ', 0],
  bomb: ['Горячая картошка', 'Коснись соперника и передай бомбу до взрыва. Останься последним!', 'Рывок', 0],
  paint: [
    'Захват территории',
    'Закрась как можно больше клеток за 45 секунд. Чужие тоже считаются!',
    'Рывок',
    45,
  ],
  space: [
    'Космические шахтёры',
    'Вези кристаллы на станцию и обходи обломки. Чем больше груз, тем ниже скорость.',
    'Ускорение',
    60,
  ],
  reaction: [
    'Реакция',
    'Жми только на зелёную звезду. Первый получает очко, ошибка отнимает одно. Цель — 7!',
    'Нажать',
    0,
  ],
  tower: [
    'Башня на скорость',
    'Ставь блоки точно друг на друга. Выступы срезаются. Победит самая высокая башня!',
    'Поставить',
    45,
  ],
  lava: ['Побег от лавы', 'Прыгай на соседние плиты, пока они не рухнули. Выживи дольше всех!', 'Прыжок', 0],
  fish: [
    'Рыбацкая битва',
    'Забрось удочку и подсеки, когда поплавок нырнёт. Редкая рыба даёт больше очков!',
    'Удочка',
    45,
  ],
  football: [
    'Карманный футбол',
    'Забивай в чужие ворота и защищай свои. Вчетвером можно сыграть два на два!',
    'Удар',
    60,
  ],
  maze: [
    'Лабиринт с ловушками',
    'Доберись до звезды в центре первым. Следи за дверями — проходы меняются!',
    'Рывок',
    0,
  ],
} as const satisfies Record<Id, readonly [string, string, string, number]>
export const directions = (id: Id) => !['heat', 'reaction', 'tower', 'fish'].includes(id)
export function randomFrom(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let x = Math.imul(s ^ (s >>> 15), 1 | s)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** Local seat indexes are assigned by the host, never by an untrusted message. */
export type Options = { seed: number; n: number; mode?: Mode; bots?: readonly number[] }
export type Frame<I extends Id> = { id: I; ms: number; done: boolean; scores: number[]; scene: State<I> }
export const stepMs = 20

export function start<I extends Id>(id: I, options: Options) {
  const { seed, n, mode = 'solo' } = options
  if (!ids.includes(id) || !Number.isInteger(seed) || !Number.isInteger(n) || n < 2 || n > 4)
    throw new RangeError('Требуются игра, целочисленный seed и 2–4 участника')
  if (mode !== 'solo' && !(mode === 'teams' && n === 4 && id === 'football'))
    throw new RangeError('Командный режим доступен для четырёх футболистов')
  const bots = new Set(options.bots)
  const valid = (i: number) => Number.isInteger(i) && i >= 0 && i < n
  if ([...bots].some((i) => !valid(i))) throw new RangeError('Нет такого места')
  const game = factories[id]({ n, mode, random: randomFrom(seed) })
  const controls: Control[] = Array.from({ length: n }, () => ({ ...idle(), tap: false }))
  let ms = 0,
    cursor = 0,
    done = false
  const seq = Array(n).fill(-1) as number[]
  function update(i: number, c: Bot) {
    const len = Math.max(1, Math.hypot(c.x, c.y)),
      last = controls[i]
    const direction = { x: c.x / len, y: c.y / len }
    // A button can go down and up between ticks. Queue its original aim,
    // but keep movement and held state up to date for the next tick.
    const tapDirection = last.tapDirection ?? (!last.held && c.held ? direction : undefined)
    controls[i] = { ...direction, held: c.held, tap: tapDirection !== undefined, tapDirection }
  }
  function advance(elapsedMs: number) {
    if (!Number.isFinite(elapsedMs) || elapsedMs < cursor || done) return
    cursor = elapsedMs
    while (!done && ms + stepMs <= cursor) {
      ms += stepMs
      for (const i of bots) update(i, game.bot(i, ms))
      done = game.tick(ms, controls)
      for (const c of controls) {
        c.tap = false
        c.tapDirection = undefined
      }
    }
  }
  function input(i: number, sequence: number, c: Bot, elapsedMs: number) {
    if (
      done ||
      !valid(i) ||
      bots.has(i) ||
      !Number.isSafeInteger(sequence) ||
      sequence <= seq[i] ||
      !Number.isFinite(elapsedMs) ||
      elapsedMs < cursor ||
      !c ||
      typeof c.held !== 'boolean' ||
      !Number.isFinite(c.x) ||
      !Number.isFinite(c.y) ||
      Math.abs(c.x) > 1 ||
      Math.abs(c.y) > 1
    )
      return false
    advance(elapsedMs)
    if (done) return false
    seq[i] = sequence
    update(i, c)
    return true
  }
  function release(i: number, elapsedMs: number) {
    if (!valid(i) || bots.has(i) || elapsedMs < cursor || !Number.isFinite(elapsedMs)) return
    advance(elapsedMs)
    controls[i] = { ...idle(), tap: false }
  }
  function view(): Frame<I> {
    return { id, ms, done, scores: [...game.scores()], scene: structuredClone(game.view()) as State<I> }
  }
  return {
    advance,
    view,
    input,
    release,
    get done() {
      return done
    },
    get ms() {
      return ms
    },
  }
}

/** Competition ranking. Equal scores share a place. */
export const places = (scores: readonly number[]) => scores.map((s) => 1 + scores.filter((v) => v > s).length)
export const points = (scores: readonly number[]) => places(scores).map((p) => 4 - p)
export function schedule(seed: number) {
  const random = randomFrom(seed),
    out: Id[] = [...ids]
  for (let i = 0; i < 5; i++) {
    const j = i + Math.floor(random() * (out.length - i))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out.slice(0, 5)
}
