import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diagramFor, diagramSchema, ledger, sample, subjectBox, zones } from '../src/diagram.ts'
import { kinds } from '../src/model.ts'
import { eventIssues, markSchema, nextEvent } from '../src/marks.ts'
import {
  cameraRoom,
  cameraShots,
  frameView,
  inside,
  isRest,
  moveTime,
  project,
  restView,
  viewAt,
  zoomLimits,
} from '../src/camera.ts'
import { fromYaml, toYaml } from '../src/yaml.ts'

const all = () => [
  ...kinds.map((kind) => ['kind ' + kind, diagramFor({ kind })]),
  ['sample', sample()],
  ['zones', zones()],
  ['ledger', ledger()],
]
const viewFor = (d, vertical, room) => (s) =>
  frameView(
    s.node === null
      ? null
      : subjectBox(
          d,
          d.nodes.findIndex((n) => n.id === s.node),
          vertical,
        ),
    s.zoom,
    room,
  )

test('S26: every node of every built-in diagram stays inside the frame when the camera is on it', () => {
  for (const [name, d] of all())
    for (const vertical of [false, true])
      for (const boxed of [false, true]) {
        const room = cameraRoom(vertical, boxed)
        d.nodes.forEach((n, i) => {
          const target = subjectBox(d, i, vertical)
          for (const zoom of [1.2, zoomLimits.normal, zoomLimits.max]) {
            const v = frameView(target, zoom, room)
            assert.ok(v.z >= 1 && v.z <= zoomLimits.max, name + ' ' + n.id + ' zoom ' + v.z)
            // At rest the whole subject was already on screen; a closer view keeps it there.
            if (!isRest(v, room.viewport))
              assert.ok(
                inside(target, v, room.viewport),
                name + ' · ' + n.id + ' · ' + (vertical ? '9:16' : '16:9'),
              )
            // Nothing past the edge of the stage comes into view.
            const r = restView(room.viewport),
              s = room.stage
            const [x0, y0] = [v.x + (s.x - r.x) / v.z, v.y + (s.y - r.y) / v.z]
            const [x1, y1] = [v.x + (s.x + s.w - r.x) / v.z, v.y + (s.y + s.h - r.y) / v.z]
            assert.ok(
              x0 >= s.x - 0.01 && y0 >= s.y - 0.01 && x1 <= s.x + s.w + 0.01 && y1 <= s.y + s.h + 0.01,
              name + ' stage',
            )
          }
        })
      }
})

test('S26: moves are pure, smooth and end exactly on the shot; a cut jumps; a hold freezes the camera', () => {
  const d = zones()
  const marks = [
    { id: 'a', type: 'camera', t: 1, node: 'tool', zoom: 1.8 },
    { id: 'b', type: 'camera', t: 4 },
  ]
  const shots = cameraShots(
    marks,
    d.nodes.map((n) => n.id),
  )
  assert.deepEqual(
    shots.map((s) => [s.t, s.node]),
    [
      [1, 'tool'],
      [4, null],
    ],
  )
  const room = cameraRoom(false)
  const of = viewFor(d, false, room)
  const rest = restView(room.viewport)
  const at = (t, cut = false, m = marks) => viewAt(shots, m, t, of, rest, cut)
  assert.deepEqual(at(0.5), rest)
  assert.deepEqual(at(1 + moveTime), of(shots[0]))
  assert.deepEqual(at(3), of(shots[0]))
  assert.deepEqual(at(4 + moveTime + 0.1), rest)
  // Same inputs, same frame.
  assert.deepEqual(at(1.4), at(1.4))
  // Halfway through the move the view is between the two ends, and it only ever closes in.
  const mid = at(1 + moveTime / 2)
  assert.ok(mid.z > 1 && mid.z < of(shots[0]).z)
  let z = 1
  for (let t = 1; t <= 1 + moveTime; t += 0.05) {
    const v = at(t)
    assert.ok(v.z >= z - 1e-9)
    z = v.z
  }
  // A cut is already there one frame later.
  assert.deepEqual(at(1 + 1 / 30, true), of(shots[0]))
  assert.deepEqual(at(4.01, true), rest)
  // A hold stops the camera at its own moment.
  const held = [...marks, { id: 'h', type: 'hold', t: 1.3 }]
  assert.deepEqual(at(2.5, false, held), at(1.3, false, held))
})

test('S26: a new shot during a move starts from where the camera is, without a jump', () => {
  const d = zones()
  const marks = [
    { id: 'a', type: 'camera', t: 1, node: 'tool' },
    { id: 'b', type: 'camera', t: 1.3, node: 'warehouse' },
  ]
  const shots = cameraShots(
    marks,
    d.nodes.map((n) => n.id),
  )
  const room = cameraRoom(false)
  const of = viewFor(d, false, room)
  const rest = restView(room.viewport)
  const before = viewAt(shots, marks, 1.2999, of, rest)
  const after = viewAt(shots, marks, 1.3001, of, rest)
  assert.ok(Math.abs(before.x - after.x) < 1 && Math.abs(before.z - after.z) < 0.01)
})

test('S26: follow mode frames focus events and code links; a camera event at the same moment wins', () => {
  const ids = ['a', 'b', 'c']
  const marks = [
    { id: '1', type: 'focus', t: 1, node: 'b' },
    { id: '2', type: 'focus', t: 3 },
    { id: '3', type: 'focus', t: 5, node: 'c' },
    { id: '4', type: 'camera', t: 5, node: 'a', zoom: 2 },
  ]
  assert.deepEqual(cameraShots(marks, ids), [{ t: 5, node: 'a', zoom: 2 }])
  const code = {
    lang: 'js',
    text: 'one()\ntwo()\nthree()',
    layout: 'side',
    links: [{ id: 'l', line: 2, node: 2, t: 7, text: 'three()' }],
  }
  assert.deepEqual(
    cameraShots(marks, ids, { follow: true, code }).map((s) => [s.t, s.node]),
    [
      [1, 'b'],
      [3, null],
      [5, 'a'],
      [7, 'c'],
    ],
  )
  // Unknown nodes fall back to the whole diagram, and the issue list names them.
  assert.equal(cameraShots([{ id: 'x', type: 'camera', t: 1, node: 'nope' }], ids)[0].node, null)
  assert.deepEqual(
    eventIssues([{ id: 'x', type: 'camera', t: 1, node: 'nope' }], {
      nodes: ids.map((id) => ({ id })),
      edges: [],
    }),
    ['Kamera · "nope" düğümü yok'],
  )
})

test('S26: schema, shortcut and YAML for the camera', () => {
  assert.ok(markSchema.safeParse({ id: 'a', type: 'camera', t: 1, node: 'x', zoom: 2.5 }).success)
  assert.ok(!markSchema.safeParse({ id: 'a', type: 'camera', t: 1, node: 'x', zoom: 3 }).success)
  assert.ok(diagramSchema.safeParse({ ...zones(), camera: { follow: true, cut: true } }).success)
  const d = zones()
  // The shortcut goes in on the node in focus, then back out.
  const first = nextEvent('camera', [{ id: 'f', type: 'focus', t: 0, node: 'warehouse' }], d, 1, 'k1')
  assert.deepEqual([first.node, first.zoom], ['warehouse', 1.6])
  const second = nextEvent('camera', [first], d, 2, 'k2')
  assert.equal(second.node, undefined)

  const text = [
    'name: Kamera',
    'scenes:',
    '  - title: Yaklaş',
    '    kind: flow',
    '    seconds: 8',
    '    diagram:',
    '      nodes:',
    '        - { id: a, label: A, x: 400, y: 450 }',
    '        - { id: b, label: B, x: 1200, y: 450 }',
    '      edges: [a -> b]',
    '      camera: { follow: true }',
    '    events:',
    '      - { t: 1, camera: b, zoom: 2 }',
    '      - { t: 4, camera: null }',
    '',
  ].join('\n')
  const r = fromYaml(text, new Map())
  assert.ok(r.ok, JSON.stringify(r.issues))
  const s = r.project.scenes[0]
  assert.deepEqual(
    s.marks.map((m) => [m.type, m.node, m.zoom]),
    [
      ['camera', 'b', 2],
      ['camera', undefined, undefined],
    ],
  )
  assert.equal(s.diagram.camera.follow, true)
  const back = toYaml(r.project).text
  assert.match(back, /camera: b, zoom: 2/)
  assert.match(back, /camera: null/)
  const again = fromYaml(back, new Map())
  assert.equal(toYaml(again.project).text, back)
})

test('S26: projected points follow the view', () => {
  const room = cameraRoom(true)
  const r = restView(room.viewport)
  assert.deepEqual(project([123, 456], r, room.viewport), [123, 456])
  const v = { x: 450, y: 700, z: 2 }
  assert.deepEqual(project([450, 700], v, room.viewport), [r.x, r.y])
  assert.deepEqual(project([460, 700], v, room.viewport), [r.x + 20, r.y])
})
