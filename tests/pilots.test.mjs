import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pilots } from '../src/pilots.ts'
import { checkProject, kinds } from '../src/model.ts'
import { planSchema } from '../src/plan.ts'
import { markSchema } from '../src/marks.ts'
import { codeSchema, invalidLinks } from '../src/code.ts'
import { addActivity, median, compare, comprehension, report, idle } from '../src/metrics.ts'

test('three editable pilots: problem, labelled simulation, before/after, limit, source and condition', () => {
  assert.equal(Object.keys(pilots).length, 3)
  for (const [name, make] of Object.entries(pilots)) {
    const p = make()
    assert.equal(checkProject(p, ''), '', name)
    planSchema.parse(p.plan)
    assert.match(p.plan.cards[2].source, /^https:\/\//)
    const titles = p.scenes.map((s) => s.title)
    assert.ok(
      titles.some((t) => t.startsWith('Önce')),
      name,
    )
    assert.ok(
      titles.some((t) => t.startsWith('Sonra')),
      name,
    )
    assert.ok(
      titles.some((t) => t.startsWith('Sınır')),
      name,
    )
    for (const s of p.scenes) {
      assert.ok(kinds.includes(s.kind))
      s.marks?.forEach((m) => markSchema.parse(m) && assert.ok(m.t < s.seconds))
      if (s.code) {
        codeSchema.parse(s.code)
        assert.equal(invalidLinks(s.code).size, 0, name + ' · ' + s.title)
      }
      if (/^(Önce|Sonra)/.test(s.title))
        assert.equal(s.sim, true, 'simulated data is labelled: ' + s.title)
    }
    assert.ok(p.cards.some((c) => c.q.includes('koşul')))
    const total = p.scenes.reduce((t, s) => t + s.seconds, 0)
    assert.ok(total >= 180 && total <= 300, name + ' · ' + total + ' sn')
  }
})
test('active time skips idle pauses; medians and the 30 % target', () => {
  const s = { activeMs: 0 }
  assert.equal(addActivity(s, 0, 5000).activeMs, 5000)
  assert.equal(addActivity(s, 0, idle + 1).activeMs, 0)
  assert.equal(median([3, 1, 2]), 2)
  assert.equal(median([4, 1, 2, 3]), 2.5)
  assert.equal(median([]), null)
  const row = (flow, min) => ({
    topic: 'A',
    flow,
    activeMs: min * 60000,
    clicks: 10,
    retakes: 1,
    renderMs: [20000],
  })
  const c = compare([row('2.0', 10), row('2.0', 12), row('yeni', 7), row('yeni', 8)], 'A')
  assert.equal(c.old.active, 11 * 60000)
  assert.ok(Math.abs(c.reduction - (1 - 7.5 / 11)) < 1e-9)
  assert.equal(c.met, true)
  assert.equal(compare([row('yeni', 7)], 'A').reduction, null)
})
test('comprehension needs five people and four who explain both cause and limit', () => {
  const a = (cause, limit, i) => ({ id: String(i), topic: 'A', participant: 'K' + i, cause, limit })
  const four = [a(1, 1, 1), a(1, 1, 2), a(1, 1, 3), a(1, 1, 4), a(1, 0, 5)].map((x) => ({
    ...x,
    cause: !!x.cause,
    limit: !!x.limit,
  }))
  assert.equal(comprehension(four, 'A').met, true)
  assert.equal(comprehension(four.slice(0, 4), 'A').met, false)
  const md = report([], four, ['A'])
  assert.match(md, /5 kişiden 5 kişi nedeni, 4 kişi çözümün sınırını, 4 kişi ikisini birden/)
  assert.match(md, /yeterli veri yok/)
  assert.doesNotMatch(md, /K1/)
})
