// From packages/games: node test/simulate.ts [--seats]
import assert from 'node:assert/strict'
import { catalog, ids, start, stepMs, type Id, type Mode } from '../src/index.ts'

const seeds = 100
const limit = 180_000 // Test watchdog only. This never ends an actual round.

function play(id: Id, n: number, seed: number, mode: Mode) {
  const game = start(id, { n, seed, mode, bots: Array.from({ length: n }, (_, i) => i) })
  game.advance(limit)
  const { done, ms, scores } = game.view()
  assert.ok(done, 'Раунд не завершился за 180 секунд')
  assert.ok(ms > 0 && ms % stepMs === 0, 'Недопустимое время окончания')
  assert.equal(scores.length, n)
  assert.ok(scores.every(Number.isSafeInteger), 'Ожидался целочисленный результат')
  const duration = catalog[id][3] * 1000
  if (duration) assert.ok(id === 'tower' ? ms <= duration : ms === duration, 'Неверная длительность')
  if (mode === 'teams') {
    // Count competing teams, not the two members of a winning team.
    assert.equal(scores[0], scores[2])
    assert.equal(scores[1], scores[3])
  }
  const competitors = mode === 'teams' ? scores.slice(0, 2) : scores
  const best = Math.max(...competitors)
  const winners = competitors.flatMap((score, i) => (score === best ? [i] : []))
  return { ms, winners }
}

function simulate(id: Id) {
  const times: number[] = []
  let ties = 0
  for (const n of [2, 3, 4]) {
    const groups = new Map<Mode, number[]>()
    for (let seed = 0; seed < seeds; seed++) {
      const mode = id === 'football' && n === 4 && seed % 2 === 0 ? 'teams' : 'solo'
      try {
        const { ms, winners } = play(id, n, seed, mode)
        times.push(ms)
        if (winners.length > 1) ties++
        const wins = groups.get(mode) ?? Array<number>(mode === 'teams' ? 2 : n).fill(0)
        for (const i of winners) wins[i] += 1 / winners.length
        groups.set(mode, wins)
      } catch (error) {
        process.exitCode = 1
        console.error(id, 'n=' + n, mode, 'seed=' + seed, error)
      }
    }
    if (process.argv.includes('--seats')) {
      for (const [mode, wins] of groups) {
        const total = wins.reduce((a, b) => a + b, 0)
        console.log(
          id,
          mode === 'teams' ? '2×2' : n,
          wins.map((w) => ((100 * w) / total).toFixed(1) + '%').join(' / '),
        )
      }
    }
  }
  const count = times.length
  const seconds = (ms: number) => (count ? Number((ms / 1000).toFixed(2)) : null)
  return {
    ID: id,
    Партий: count,
    'Мин, с': seconds(Math.min(...times)),
    'Среднее, с': seconds(times.reduce((a, b) => a + b, 0) / count),
    'Макс, с': seconds(Math.max(...times)),
    Ничьих: ties,
    'Доля, %': count ? Number(((100 * ties) / count).toFixed(1)) : null,
  }
}

if (process.argv.includes('--seats')) {
  console.log('Доли побед по стартовым позициям. При ничьей победа делится поровну.')
}
const report = ids.map(simulate)
console.table(report)
console.log(
  'Завершено',
  report.reduce((sum, row) => sum + row.Партий, 0),
  'из',
  ids.length * 3 * seeds,
  'партий.',
)
console.log('Ничья означает общее первое место. В 50 матчах 2×2 сравниваются команды.')
