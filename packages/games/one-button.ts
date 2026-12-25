import type { Control, ClassicGameId, Simulation } from '../shared/game.ts'
import { randomFrom } from '../../tusa/packages/games/src/index.ts'

const frame = 20
type Tone = 'neutral' | 'go' | 'wait' | 'good' | 'bad'
type Cue = { cue: string; tone: Tone; progress?: number; target?: [number, number]; detail?: string }
type Pad = { held: boolean; tap: boolean; drop: boolean; seq: number }
type Seat = {
  score: number; status: string; until: number; last: number
  meter: number; count: number; mark: number; start: number; ready: number
}
type Table = { seconds: number; action: string }

// Each game uses the same physical button, but has a distinct decision.
export const oneButtonCatalog = {
  ice: { seconds: 14, action: 'Прижаться' },
  gold: { seconds: 15, action: 'Копать' },
  heat: { seconds: 16, action: 'Газ' },
  bomb: { seconds: 16, action: 'Передать' },
  paint: { seconds: 14, action: 'В такт' },
  space: { seconds: 15, action: 'Стыковка' },
  reaction: { seconds: 13, action: 'Поймать свет' },
  tower: { seconds: 17, action: 'Поднять блок' },
  lava: { seconds: 15, action: 'Прыжок' },
  fish: { seconds: 17, action: 'Удочка' },
  football: { seconds: 16, action: 'Удар' },
  maze: { seconds: 15, action: 'Выбрать' },
} as const satisfies Record<ClassicGameId, Table>

const symbols = ['★', '●', '▲', '■'] as const
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const inside = (x: number, [a, b]: readonly number[]) => x >= a! - 1e-8 && x <= b! + 1e-8
const dock: [number, number] = [0.34, 0.69]
const lift: [number, number] = [0.48, 0.85]
const rhythm: [number, number] = [0.26, 0.78]
const jump: [number, number] = [0.47, 0.87]
const heatMark: [number, number] = [0.5, 0.85]
const keeper: [number, number] = [0.34, 0.66]
const modeFor = (id: ClassicGameId) => oneButtonCatalog[id]

export function startOneButton(id: ClassicGameId, seed: number, n: number): Simulation {
  if (!Number.isInteger(n) || n < 2 || n > 4 || !Number.isInteger(seed))
    throw new RangeError('Требуются seed и от двух до четырёх игроков')
  const rng = randomFrom(seed)
  const rand = (max: number) => Math.floor(rng() * max)
  const phaseShift = rand(6) * frame
  const stop = modeFor(id).seconds * 1000
  const seats: Seat[] = Array.from({ length: n }, () => ({
    score: 0, status: '', until: 0, last: 0, meter: 0, count: 0,
    mark: -1, start: -1, ready: 0,
  }))
  const pads: Pad[] = Array.from({ length: n }, () => ({ held: false, tap: false, drop: false, seq: -1 }))
  const signals = Array.from({ length: 7 }, () => 600 + rand(12) * frame)
  const paths = Array.from({ length: 12 }, (_, i) => (rand(3) + i) % 4)
  // Same public symbol sequence and timing for all seats; no decision depends on arrival race.
  const goal = rand(symbols.length)
  for (const i of [1, 4, 6, 9]) paths[i] = goal
  const teams = id === 'football' && n === 4
  let ms = 0, cursor = 0, done = false
  let holder = rand(n), nextPass = 0, fuse = 3800, bombs = 0

  function feedback(s: Seat, message: string, value = 0) {
    s.score += value
    s.status = message
    s.until = ms + 690
  }
  function elapsed(period: number, offset = 0) {
    const t = Math.max(0, ms + offset)
    return [Math.floor(t / period), t % period / period] as const
  }
  function footballCue() {
    const [cycle, p] = elapsed(2450, phaseShift)
    // The keeper leaves the centre on either side; the safe window is long.
    const save = inside(p, keeper)
    return { cycle, p, save }
  }
  function signal() {
    const cycle = Math.floor(ms / 2180)
    const t = ms % 2180
    const start = signals[cycle % signals.length]!
    return { cycle, active: t >= start && t < start + 850, ready: t < start }
  }
  function forEach(fn: (seat: Seat, pad: Pad, i: number) => void) {
    seats.forEach((s, i) => fn(s, pads[i]!, i))
  }

  function tick() {
    switch (id) {
      case 'ice': {
        const braced = inside(elapsed(2420, phaseShift)[1], [0.3, 0.73])
        if (ms % 200 === 0) forEach((s, p) => {
          if (p.held && braced) feedback(s, '+1 · крепко держишься', 1)
          if (p.held && !braced && s.score > 0) feedback(s, 'Отпусти на спокойном льду', -1)
        })
        break
      }
      case 'gold':
        forEach((s, p) => {
          if (p.tap && ms - s.last >= 80) {
            s.last = ms
            if (s.count < 5) { s.count++; feedback(s, s.count === 5 ? 'Полный мешок. Пауза!' : 'Монета в мешке') }
            else { s.count = 2; feedback(s, 'Просыпалось!') }
          }
          if (s.count === 5 && !p.held && ms - s.last >= 700) {
            s.count = 0
            feedback(s, '+5 · мешок сдан', 5)
          }
        })
        break
      case 'heat':
        forEach((s, p) => {
          if (p.held && ms >= s.ready) {
            s.meter = clamp(s.meter + 0.012)
            if (s.meter >= 1) {
              s.ready = ms + 1100
              feedback(s, 'Перегрев! Отпусти газ')
            } else if (ms % 160 === 0) s.score++
          } else s.meter = clamp(s.meter - 0.024)
        })
        break
      case 'bomb':
        if (ms >= fuse) {
          feedback(seats[holder]!, 'Бах! −1', -1)
          holder = (holder + 1) % n
          nextPass = ms + 430
          fuse = ms + [3400, 3900, 3650, 4100][bombs++ % 4]!
        } else if (pads[holder]!.tap && ms >= nextPass) {
          feedback(seats[holder]!, 'Передано!')
          holder = (holder + 1) % n
          nextPass = ms + 520
        }
        break
      case 'paint': {
        const [cycle, p] = elapsed(1160)
        forEach((s, pad) => {
          if (!pad.tap) return
          if (!inside(p, rhythm) || s.mark === cycle) {
            if (s.mark !== cycle) { s.count = 0; feedback(s, 'Мимо ритма') }
            s.mark = cycle
            return
          }
          s.count = s.mark === cycle - 1 ? s.count + 1 : 1
          s.mark = cycle
          const v = s.count % 3 === 0 ? 2 : 1
          feedback(s, v === 2 ? '+2 · три в ритм!' : '+1 · в такт', v)
        })
        break
      }
      case 'space': {
        const [cycle, p] = elapsed(2250, phaseShift)
        forEach((s, pad) => {
          if (!pad.tap || s.mark === cycle) return
          s.mark = cycle
          if (inside(p, dock)) feedback(s, '+2 · пристыковался', 2)
          else feedback(s, 'Мимо станции')
        })
        break
      }
      case 'reaction': {
        const { cycle, active, ready } = signal()
        forEach((s, p) => {
          if (!p.tap || s.mark === cycle) return
          s.mark = cycle
          if (active) feedback(s, '+1 · поймал свет', 1)
          else if (ready) feedback(s, 'Рано! −1', -1)
          else feedback(s, 'Поздно')
        })
        break
      }
      case 'tower':
        forEach((s, p) => {
          if (p.tap && ms >= s.ready) s.start = ms
          if (s.start < 0) return
          const height = clamp((ms - s.start) / 1400)
          if (p.drop) {
            if (inside(height, lift)) feedback(s, '+1 · блок на месте', 1)
            else feedback(s, 'Не попал в зону')
            s.start = -1
            s.ready = ms + 260
          } else if (!p.held) {
            // The connection reset is not a voluntary release and cannot score.
            s.start = -1
          } else if (height >= 1) {
            s.start = -1
            s.ready = ms + 260
            feedback(s, 'Слишком высоко')
          }
        })
        break
      case 'lava': {
        const [cycle, p] = elapsed(2150, phaseShift)
        forEach((s, pad) => {
          if (!pad.tap || s.mark === cycle) return
          s.mark = cycle
          if (inside(p, jump)) feedback(s, '+1 · перепрыгнул!', 1)
          else feedback(s, p < jump[0] ? 'Слишком рано' : 'Опоздал')
        })
        break
      }
      case 'fish':
        forEach((s, p) => {
          if (s.start >= 0 && ms >= s.ready + 870) {
            s.start = -1
            s.ready = ms + 280
            feedback(s, 'Рыба сорвалась')
          }
          if (!p.tap) return
          if (s.start < 0) {
            if (ms < s.ready) return
            s.start = ms
            // Equal bite timing for the same cast number for every seat.
            s.ready = ms + 600 + signals[s.count++ % signals.length]!
            feedback(s, 'Поплавок в воде')
          } else {
            if (ms >= s.ready) {
              const v = s.count % 3 === 0 ? 2 : 1
              feedback(s, v === 2 ? '+2 · крупная рыба' : '+1 · поймал', v)
            } else feedback(s, 'Рано подсекать')
            s.start = -1
            s.ready = ms + 300
          }
        })
        break
      case 'football': {
        const { cycle, save } = footballCue()
        forEach((s, p, i) => {
          if (!p.tap || s.mark === cycle) return
          s.mark = cycle
          if (!save) {
            feedback(s, '+1 · гол!', 1)
            if (teams) feedback(seats[(i + 2) % n]!, '+1 · гол команды!', 1)
          } else feedback(s, 'Вратарь поймал')
        })
        break
      }
      case 'maze': {
        const [cycle] = elapsed(1460)
        const found = paths[cycle % paths.length] === goal
        forEach((s, p) => {
          if (!p.tap || s.mark === cycle) return
          s.mark = cycle
          if (found) feedback(s, '+1 · верная дверь', 1)
          else feedback(s, 'Ловушка! −1', -1)
        })
        break
      }
    }
  }

  function common(): Cue {
    switch (id) {
      case 'ice': {
        const p = elapsed(2420, phaseShift)[1]
        const yes = inside(p, [0.3, 0.73])
        return { cue: yes ? 'Трещит! Держи' : 'Спокойно. Отпусти', tone: yes ? 'go' : 'wait', progress: p, target: [0.3, 0.73] }
      }
      case 'gold': return { cue: 'Наполни мешок', tone: 'neutral', detail: 'Пять монет, потом пауза' }
      case 'heat': return { cue: 'Газ и охлаждение', tone: 'neutral', target: heatMark }
      case 'bomb': return { cue: 'Бомба у игрока ' + (holder + 1), tone: 'wait', detail: 'У кого бомба — передай дальше' }
      case 'paint': {
        const [cycle, p] = elapsed(1160)
        return { cue: inside(p, rhythm) ? 'ТАКТ ' + (cycle % 3 + 1) + '/3' : 'Жди такт', tone: inside(p, rhythm) ? 'go' : 'wait', progress: p, target: rhythm }
      }
      case 'space': {
        const p = elapsed(2250, phaseShift)[1]
        return { cue: inside(p, dock) ? 'Стыкуйся!' : 'Жди зону', tone: inside(p, dock) ? 'go' : 'wait', progress: p, target: dock }
      }
      case 'reaction': {
        const s = signal()
        return { cue: s.active ? 'ЗЕЛЁНЫЙ!' : s.ready ? 'Красный. Жди' : 'Сигнал прошёл', tone: s.active ? 'go' : 'wait' }
      }
      case 'tower': return { cue: 'Подними и отпусти блок', tone: 'neutral', target: lift }
      case 'lava': {
        const p = elapsed(2150, phaseShift)[1]
        return { cue: inside(p, jump) ? 'ПРЫГАЙ!' : 'Беги. Жди барьер', tone: inside(p, jump) ? 'go' : 'wait', progress: p, target: jump }
      }
      case 'fish': return { cue: 'Забрось, затем подсеки', tone: 'neutral', detail: 'Смотри на подпись своей удочки' }
      case 'football': {
        const { p, save } = footballCue()
        return { cue: save ? 'Вратарь на месте' : 'Ворота открыты!', tone: save ? 'wait' : 'go', progress: p, detail: teams ? '1 и 3 против 2 и 4' : 'Один удар за выход вратаря' }
      }
      case 'maze': {
        const [cycle] = elapsed(1460)
        const actual = paths[cycle % paths.length]!
        return { cue: 'Дверь ' + symbols[actual], tone: 'neutral', detail: 'Твоя метка: ' + symbols[goal] }
      }
    }
  }

  function player(s: Seat, i: number) {
    let status = s.until > ms ? s.status : undefined
    let progress: number | undefined
    if (id === 'gold') {
      progress = s.count / 5
      if (s.count === 5) status = 'Полный мешок. Пауза!'
    }
    if (id === 'heat') {
      progress = s.meter
      if (ms < s.ready) status = 'Охлаждение'
    }
    if (id === 'tower') progress = s.start >= 0 ? clamp((ms - s.start) / 1400) : 0
    if (id === 'fish' && s.start >= 0) {
      const bite = ms >= s.ready
      status = bite ? 'Клюёт! Подсекай!' : 'Жди поклёвку'
      // The exact bite deadline is private; only the current visual state is shared.
      progress = bite ? 1 : 0
    }
    if (id === 'bomb' && i === holder) status = 'У тебя бомба!'
    return { score: s.score, status, progress }
  }

  function advance(elapsedMs: number) {
    if (!Number.isFinite(elapsedMs) || elapsedMs < cursor || done) return
    cursor = Math.min(stop, elapsedMs)
    while (ms + frame <= cursor) {
      ms += frame
      tick()
      for (const p of pads) { p.tap = false; p.drop = false }
    }
    done = ms >= stop
  }
  function input(i: number, seq: number, c: Control, elapsedMs: number) {
    if (!Number.isInteger(i) || done || !Number.isSafeInteger(seq) ||
        !Number.isFinite(elapsedMs) || elapsedMs < cursor ||
        !c || !Number.isFinite(c.x) || !Number.isFinite(c.y) || Math.abs(c.x) > 1 || Math.abs(c.y) > 1 ||
        typeof c.held !== 'boolean') return false
    const pad = pads[i]
    if (!pad || seq <= pad.seq) return false
    advance(elapsedMs)
    if (done) return false
    pad.tap ||= !pad.held && c.held
    pad.drop ||= pad.held && !c.held
    pad.held = c.held
    pad.seq = seq
    return true
  }
  function release(i: number, elapsedMs: number) {
    if (!Number.isInteger(i) || !pads[i] || elapsedMs < cursor || !Number.isFinite(elapsedMs)) return
    advance(elapsedMs)
    Object.assign(pads[i]!, { held: false, tap: false, drop: false })
  }
  return {
    advance, input, release,
    view: () => ({ id, ms, done, scores: seats.map(s => s.score),
      scene: { oneButton: { ...common(), players: seats.map(player) }, teams } }),
    get done() { return done },
    get ms() { return ms },
  }
}
