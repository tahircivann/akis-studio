import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  diagramError,
  ledger,
  listState,
  listBoxes,
  listIssues,
  labelOverlaps,
  groupIssues,
  limits,
} from '../src/diagram.ts'
import {
  markSchema,
  eventState,
  ledgerMarks,
  nextEvent,
  eventIssues,
  walkthrough,
} from '../src/marks.ts'
import { toYaml, fromYaml } from '../src/yaml.ts'
import { makeProject, draft } from '../src/model.ts'

const list = (rows, tx) => ({
  rows: Array.from({ length: rows }, (_, i) => 'tablo_' + (i + 1)),
  ...(tx ? { tx } : {}),
})
const node = (extra = {}) => ({
  id: 'n',
  item: 'data',
  hue: 'green',
  x: 400,
  y: 450,
  scale: 0.6,
  label: 'Depo',
  ...extra,
})

test('S34: a list has at most 12 rows and its transaction stays inside it', () => {
  const ok = (l) => diagramError({ v: 1, nodes: [node({ list: l })], edges: [] }) === ''
  assert.ok(ok(list(12)))
  assert.ok(ok(list(9, { from: 1, to: 9, label: 'BEGIN … COMMIT' })))
  assert.equal(ok(list(13)), false)
  assert.equal(ok({ rows: [] }), false)
  assert.equal(ok(list(4, { from: 3, to: 2 })), false)
  assert.equal(ok(list(4, { from: 2, to: 5 })), false)
  assert.equal(ok({ rows: ['x'.repeat(33)] }), false)
  assert.equal(diagramError(ledger()), '')
})

test('S34: an error inside the transaction rolls its rows back; rows outside stay', () => {
  const l = list(6, { from: 3, to: 5 })
  const done = (r) => ({ row: r, state: 'done' })
  const rows = listState(l, [
    done(1),
    done(2),
    done(3),
    done(4),
    { row: 5, state: 'run' },
    { row: 5, state: 'fail' },
  ])
  assert.deepEqual(rows, ['done', 'done', 'undo', 'undo', 'fail', 'wait'])
  // A failure outside the transaction touches nothing else.
  assert.deepEqual(listState(l, [done(3), done(4), { row: 6, state: 'fail' }]), [
    'wait',
    'wait',
    'done',
    'done',
    'wait',
    'fail',
  ])
  // Without a transaction every row is on its own.
  assert.deepEqual(listState(list(3), [done(1), { row: 2, state: 'fail' }]), ['done', 'fail', 'wait'])
  // A running row in the transaction is rolled back too; rows past the end are ignored.
  assert.deepEqual(
    listState(list(3, { from: 1, to: 3 }), [
      { row: 1, state: 'run' },
      { row: 2, state: 'fail' },
      done(9),
    ]),
    ['undo', 'fail', 'wait'],
  )
})

test('S34: the example: four tables one by one, the transaction fails on its third table', () => {
  const d = ledger()
  const ev = eventState(ledgerMarks(), 9)
  assert.deepEqual(listState(d.nodes[1].list, ev.steps.warehouse), ['done', 'done', 'done', 'done'])
  assert.deepEqual(listState(d.nodes[2].list, ev.steps.db), [
    'undo',
    'undo',
    'fail',
    ...Array(6).fill('wait'),
  ])
  // Before the failure the first two database rows read as done.
  const before = eventState(ledgerMarks(), 1.75)
  assert.deepEqual(listState(d.nodes[2].list, before.steps.db).slice(0, 2), ['done', 'done'])
  assert.deepEqual(eventIssues(ledgerMarks(), d), [])
  for (const m of ledgerMarks()) assert.ok(markSchema.safeParse(m).success)
})

test('S34: lists stay readable in both formats; the audit warns otherwise', async () => {
  const d = ledger()
  for (const v of [false, true]) {
    assert.deepEqual(labelOverlaps(d, v), [])
    assert.deepEqual(listIssues(d, v), [])
  }
  // 9:16 rows are drawn at 28 px of 900, about 11 px on a 360 px wide phone.
  assert.ok(listBoxes(d, true).every((b) => (b.size * 360) / 900 >= 11))
  // Twelve rows, each at the length limit, are flagged as cut in 9:16.
  const wide = {
    v: 1,
    nodes: [node({ x: 200, list: { rows: Array(12).fill('ç'.repeat(32)) } })],
    edges: [],
    portrait: [{ x: 450, y: 400, scale: 0.4 }],
  }
  assert.ok(listIssues(wide, true).some((t) => /sığmıyor/.test(t)))
  // A list off the frame or over another node is flagged.
  const off = {
    v: 1,
    nodes: [
      node({ x: 1500, list: list(12), side: undefined }),
      { ...node(), id: 'm', x: 900, label: 'Öteki' },
    ],
    edges: [],
  }
  off.nodes[0].list.side = 'right'
  assert.ok(listIssues(off, false).some((t) => /dışına/.test(t)))
  const { audit } = await import('../src/readability.ts')
  assert.ok(
    audit([{ id: 'a', kind: 'flow', title: 'Kısa', seconds: 10, notes: '', diagram: off }]).some((f) =>
      /listesi/.test(f.text),
    ),
  )
  // Groups grow to hold their nodes' lists.
  const grouped = {
    ...d,
    groups: [{ id: 'g', label: 'Bulut', hue: 'purple', nodes: ['warehouse', 'db'] }],
  }
  assert.deepEqual(groupIssues(grouped, false), [])
})

test('S34: step events: schema, shortcut, YAML short form and the walkthrough', () => {
  assert.equal(
    markSchema.safeParse({ id: 'a', type: 'step', t: 1, node: 'db', row: 2, state: 'done' }).success,
    true,
  )
  assert.equal(
    markSchema.safeParse({ id: 'a', type: 'step', t: 1, node: 'db', row: 2, state: 'ok' }).success,
    false,
  )
  assert.equal(
    markSchema.safeParse({ id: 'a', type: 'state', t: 1, node: 'db', state: 'undo' }).success,
    false,
  )
  const d = ledger()
  const a = nextEvent('step', [], d, 1, 'a')
  assert.deepEqual([a.node, a.row, a.state], ['warehouse', 1, 'run'])
  const b = nextEvent('step', [a], d, 2, 'b')
  assert.deepEqual([b.row, b.state], [1, 'done'])
  assert.deepEqual([nextEvent('step', [a, b], d, 3, 'c').row], [2])
  assert.ok(
    eventIssues([{ id: 'x', type: 'step', t: 1, node: 'tool', row: 1, state: 'done' }], d)[0].match(
      /liste yok/,
    ),
  )
  assert.ok(
    eventIssues(
      [{ id: 'x', type: 'step', t: 1, node: 'warehouse', row: 7, state: 'done' }],
      d,
    )[0].match(/7\. satır yok/),
  )
  const p = makeProject('L', draft('L', 'A | b'))
  Object.assign(p.scenes[0], { kind: 'flow', seconds: 10, diagram: d, marks: ledgerMarks() })
  const { text } = toYaml(p)
  assert.match(text, /\{ t: 0\.2, step: warehouse, row: 1, is: run \}/)
  assert.match(text, /\n +- olaylar\n/)
  const back = fromYaml(text)
  assert.ok(back.ok, JSON.stringify(back.issues))
  assert.equal(toYaml(back.project).text, text)
  const walk = walkthrough(
    d,
    12,
    (() => {
      let i = 0
      return () => 'w' + i++
    })(),
  )
  assert.ok(walk.some((m) => m.type === 'step' && m.node === 'db'))
  assert.equal(limits.nodes, 40)
})

test('found while making a video: subtitles over labels, and events at the same moment', async () => {
  const { audit } = await import('../src/readability.ts')
  const low = {
    v: 1,
    nodes: [
      { id: 'a', item: 'rack', hue: 'blue', x: 400, y: 450, scale: 0.6, label: 'Üst' },
      { id: 'b', item: 'file', hue: 'amber', x: 400, y: 770, scale: 0.45, label: 'Alttaki dosya' },
    ],
    edges: [{ from: 'a', to: 'b' }],
  }
  const scene = { id: 's', kind: 'flow', title: 'Kısa', seconds: 6, notes: '', diagram: low }
  const cues = [{ from: 0, to: 3, text: 'Bir altyazı.' }]
  assert.ok(
    audit([{ ...scene, cues }]).some((f) =>
      /Altyazı düğüm etiketini ya da listeyi kapatıyor · Alttaki dosya/.test(f.text),
    ),
  )
  assert.ok(!audit([scene]).some((f) => /Altyazı/.test(f.text)))
  // Counters set at the same time keep the order they were written in the file.
  const text =
    'name: X\nscenes:\n  - title: A\n    kind: flow\n    seconds: 5\n    events:\n      - { t: 1, count: Birinci, value: 1 }\n      - { t: 1, count: İkinci, value: 2 }\n'
  for (let i = 0; i < 3; i++) {
    const r = fromYaml(text)
    assert.deepEqual(
      eventState(r.project.scenes[0].marks, 2).counts.map((c) => c.label),
      ['Birinci', 'İkinci'],
    )
  }
})
