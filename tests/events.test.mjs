import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  markSchema,
  markTypes,
  legacyTypes,
  eventTypes,
  legacyAs,
  eventState,
  diagramState,
  backoffMarks,
  nextEvent,
  eventIssues,
  heldTime,
  clipMarks,
  travel,
} from '../src/marks.ts'
import { splitScene, makeProject, draft, replaceRange, checkProject } from '../src/model.ts'
import { zones } from '../src/diagram.ts'

const ok = (m) => markSchema.safeParse(m).success
const steps = () => [
  { id: 'f1', type: 'focus', t: 0.5, node: 'tool' },
  { id: 's1', type: 'send', t: 1, from: 'manifest', to: 'tool', text: 'manifest' },
  { id: 'n1', type: 'note', t: 2, node: 'tool', text: 'Önce kuru çalıştır' },
  { id: 'c1', type: 'count', t: 3, text: 'Silinecek satır', value: 1240 },
  { id: 'st', type: 'state', t: 4, node: 'warehouse', state: 'ok' },
  { id: 'c2', type: 'count', t: 5, text: 'Silinecek satır', value: 0 },
  { id: 'f2', type: 'focus', t: 6 },
]

test('S33: general event types next to the five request marks, all in one schema', () => {
  assert.deepEqual(Object.keys(eventTypes), [
    'focus',
    'send',
    'state',
    'note',
    'count',
    'step',
    'camera',
    'term',
  ])
  assert.deepEqual(Object.keys(markTypes), [...Object.keys(legacyTypes), ...Object.keys(eventTypes)])
  // Every request mark says what it means in the general vocabulary.
  assert.deepEqual(Object.keys(legacyAs), Object.keys(legacyTypes))
  for (const m of steps()) assert.ok(ok(m), m.id)
  assert.equal(ok({ id: 'x', type: 'send', t: 1, from: 'a' }), false)
  assert.equal(ok({ id: 'x', type: 'state', t: 1, node: 'a' }), false)
  assert.equal(ok({ id: 'x', type: 'state', t: 1, node: 'a', state: 'gone' }), false)
  assert.equal(ok({ id: 'x', type: 'note', t: 1, text: 'a' }), false)
  assert.equal(ok({ id: 'x', type: 'count', t: 1, text: 'a' }), false)
  assert.equal(ok({ id: 'x', type: 'count', t: 1, text: 'a', value: 1.5 }), false)
  assert.equal(ok({ id: 'x', type: 'note', t: 1, node: 'a', text: 'x'.repeat(81) }), false)
  assert.equal(ok({ id: 'x', type: 'send', t: 1, from: 'a', to: 'b', text: 'x'.repeat(41) }), false)
  // Old marks and backups parse unchanged.
  for (const m of backoffMarks()) assert.ok(ok(m))
})

test('S33: the screen state is a pure function of the events and the time', () => {
  const m = steps()
  assert.deepEqual(eventState(m, 0.2), {
    focus: null,
    steps: {},
    sends: [],
    states: {},
    notes: [],
    counts: [],
    term: [],
    cursor: null,
    frozen: false,
  })
  const a = eventState(m, 1 + travel / 2)
  assert.equal(a.focus.node, 'tool')
  assert.equal(a.focus.alpha, 1)
  assert.equal(a.sends.length, 1)
  assert.ok(Math.abs(a.sends[0].u - 0.5) < 1e-9)
  assert.equal(eventState(m, 1 + travel + 0.01).sends.length, 0)
  const b = eventState(m, 3.3)
  assert.equal(b.notes[0].text, 'Önce kuru çalıştır')
  assert.ok(b.counts[0].shown > 0 && b.counts[0].shown < 1240, 'rolls to the value')
  assert.equal(eventState(m, 3.7).counts[0].shown, 1240)
  assert.deepEqual(eventState(m, 4.5).states, { warehouse: 'ok' })
  assert.equal(eventState(m, 5.8).counts[0].shown, 0)
  assert.equal(eventState(m, 6.1).focus, null)
  // Same time, same state, in any order of the input.
  assert.deepEqual(eventState(m, 3.3), eventState(m.slice().reverse(), 3.3))
  // An empty note takes the note away.
  const cleared = [...m, { id: 'n2', type: 'note', t: 7, node: 'tool', text: '' }]
  assert.deepEqual(eventState(cleared, 7.5).notes, [])
})

test('S33: request marks and general events share one timeline without changing each other', () => {
  const mixed = [...backoffMarks(), ...steps()]
  for (const t of [0.3, 1.5, 2, 4, 7.5, 9])
    assert.deepEqual(diagramState(mixed, t), diagramState(backoffMarks(), t), 'request at ' + t)
  for (const t of [0.3, 1.5, 3.3, 6.5])
    assert.deepEqual(eventState(mixed, t), eventState(steps(), t), 'events at ' + t)
})

test('S33: a hold freezes events too, until the next mark', () => {
  const m = [...steps(), { id: 'h', type: 'hold', t: 1.2 }, { id: 'h2', type: 'hold', t: 1.5 }]
  assert.equal(heldTime(m, 1.1), null)
  assert.equal(heldTime(m, 1.9), 1.2)
  const frozen = eventState(m, 1.9)
  assert.equal(frozen.frozen, true)
  assert.ok(Math.abs(frozen.sends[0].u - 0.2 / travel) < 1e-9)
  assert.equal(eventState(m, 2.1).frozen, false)
})

test('S33: cuts, splits and sentence fixes move events with the same rules as marks', () => {
  const p = makeProject('V', draft('V', 'A | bir iki'))
  const scene = { ...p.scenes[0], seconds: 10, marks: steps() }
  const [left, right] = splitScene([scene], 0, 3.5)
  assert.deepEqual(
    left.marks.map((m) => m.id),
    ['f1', 's1', 'n1', 'c1'],
  )
  assert.deepEqual(
    right.marks.map((m) => [m.id, m.t]),
    [
      ['st', 0.5],
      ['c2', 1.5],
      ['f2', 2.5],
    ],
  )
  // Fields other than the time stay as they were.
  assert.deepEqual(right.marks[0], { ...steps()[4], t: 0.5 })
  assert.deepEqual(
    clipMarks(steps(), 2, 2).map((m) => m.id),
    ['n1', 'c1'],
  )
  const s = {
    id: 's',
    kind: 'flow',
    title: 'Silme',
    notes: '',
    seconds: 10,
    voice: new Blob(['x']),
    cues: [
      { from: 0, to: 3, text: 'Bir.' },
      { from: 3, to: 7, text: 'İki.' },
      { from: 7, to: 10, text: 'Üç.' },
    ],
    marks: steps(),
  }
  const r = replaceRange([s], 0, 3, 7, { voice: new Blob(['y']), seconds: 2 })
  const after = r.scenes.flatMap((x, i) =>
    (x.marks ?? []).map((m) => [m.id, r.scenes.slice(0, i).reduce((n, k) => n + k.seconds, 0) + m.t]),
  )
  assert.deepEqual(
    after.find(([id]) => id === 'f1'),
    ['f1', 0.5],
  )
  // Events inside the replaced range are reported, not moved.
  assert.deepEqual(r.conflicts.marks.map((m) => m.id).sort(), ['c1', 'c2', 'f2', 'st'])
})

test('S33: shortcut keys add the next node, the next edge or the focused node', () => {
  const d = zones()
  const a = nextEvent('focus', [], d, 1, 'a')
  assert.equal(a.node, d.nodes[0].id)
  assert.equal(nextEvent('focus', [a], d, 2, 'b').node, d.nodes[1].id)
  const s = nextEvent('send', [], d, 1, 's')
  assert.deepEqual([s.from, s.to], [d.edges[0].from, d.edges[0].to])
  assert.deepEqual(
    [nextEvent('send', [s], d, 2, 't').from, nextEvent('send', [s], d, 2, 't').to],
    [d.edges[1].from, d.edges[1].to],
  )
  assert.equal(nextEvent('note', [a], d, 2, 'n').node, a.node)
  assert.equal(nextEvent('state', [a], d, 2, 'n').state, 'ok')
  const c = nextEvent('count', [], d, 1, 'c')
  assert.equal(nextEvent('count', [c], d, 2, 'd').value, 2)
  for (const m of [a, s, c]) assert.ok(ok(m))
  // Request marks keep their old shape.
  assert.deepEqual(nextEvent('retry', [], d, 1, 'r'), { id: 'r', type: 'retry', t: 1 })
})

test('S33: events that point at missing nodes are reported, texts are privacy checked', async () => {
  const d = zones()
  assert.deepEqual(eventIssues(steps(), d), [])
  const bad = eventIssues(
    [
      { id: 'a', type: 'focus', t: 0, node: 'nope' },
      { id: 'b', type: 'send', t: 0, from: 'term', to: 'db' },
    ],
    d,
  )
  assert.equal(bad.length, 2)
  // An edge may be travelled backwards.
  assert.deepEqual(eventIssues([{ id: 'c', type: 'send', t: 0, from: 'tool', to: 'term' }], d), [])
  const { audit } = await import('../src/readability.ts')
  const scene = { id: 'a', kind: 'flow', title: 'Kısa', seconds: 10, notes: '', diagram: d }
  assert.ok(
    audit([{ ...scene, marks: [{ id: 'a', type: 'focus', t: 0, node: 'nope' }] }]).some((f) =>
      /düğümü yok/.test(f.text),
    ),
  )
  const p = makeProject('V', {
    scenes: [{ kind: 'flow', title: 'Sahne', seconds: 10, notes: '' }],
    cards: [],
  })
  p.scenes[0].marks = [{ id: 'n', type: 'note', t: 1, node: 'n0', text: 'Ayşe Yılmaz' }]
  assert.match(checkProject(p, 'Ayşe Yılmaz'), /İşaret/)
})
