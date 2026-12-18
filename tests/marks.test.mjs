import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diagramState, backoffMarks, clipMarks, firstFrame, travel } from '../src/marks.ts'
import { splitScene, makeProject, draft } from '../src/model.ts'

test('the example scenario shows four attempts at 0, 1, 3 and 7 seconds and holds success', () => {
  const m = backoffMarks()
  const starts = [0, 1, 3, 7].map((t) => diagramState(m, t + 0.01))
  assert.deepEqual(
    starts.map((s) => s.attempt),
    [1, 2, 3, 4],
  )
  for (const s of starts) assert.ok(s.pulse !== null && s.pulse < 0.05)
  // While waiting between attempts, nothing travels.
  for (const t of [0.97, 2, 2.9, 5, 6.9]) assert.equal(diagramState(m, t).pulse, null, 'wait at ' + t)
  assert.match(diagramState(m, 2).label, /Zaman aşımı\s+·\s+1\.0 sn bekle/)
  // After the fourth attempt the final state stays until the scene ends, also at 12 s.
  for (const t of [9, 12, 17.9]) {
    const s = diagramState(m, t)
    assert.equal(s.tone, 'ok')
    assert.equal(s.attempt, 4)
    assert.equal(s.pulse, null)
  }
})
test('a hold mark freezes the diagram until the next mark', () => {
  const m = [
    { id: 'a', type: 'request', t: 0 },
    { id: 'h', type: 'hold', t: 0.5 },
    { id: 'b', type: 'timeout', t: 4 },
  ]
  const frozen = diagramState(m, 3)
  assert.equal(frozen.frozen, true)
  assert.ok(Math.abs(frozen.pulse - 0.5 / travel) < 1e-9)
  assert.equal(diagramState(m, 4).tone, 'fail')
})
test('a split and a trim keep marks at the same place relative to the audio', () => {
  const p = makeProject('V', draft('V', 'A | bir iki'))
  const scene = {
    ...p.scenes[0],
    seconds: 10,
    cues: [{ from: 6, to: 7, text: 'x' }],
    marks: backoffMarks(),
  }
  const [left, right] = splitScene([scene], 0, 5)
  assert.deepEqual(
    left.marks.map((m) => m.t),
    [0, 0.95, 1, 1.95, 3, 3.95],
  )
  assert.deepEqual(
    right.marks.map((m) => m.t),
    [2, 2.95],
  )
  assert.equal(right.cues[0].from - right.marks[0].t, 6 - 7)
  assert.deepEqual(
    clipMarks(scene.marks, 1, 3).map((m) => m.t),
    [0, 0.95, 2, 2.95].filter((t) => t < 3),
  )
})
test('preview and export use the same state, so a mark starts on the same frame', () => {
  const m = [{ id: 'a', type: 'request', t: 1.23 }]
  const f = firstFrame(1.23)
  assert.equal(diagramState(m, (f - 1) / 30).pulse, null)
  assert.notEqual(diagramState(m, f / 30).pulse, null)
  // Old projects without marks keep the idle state.
  assert.equal(diagramState(undefined, 3).label, '')
})
