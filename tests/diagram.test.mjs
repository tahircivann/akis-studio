import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  diagramSchema,
  diagramError,
  preset,
  diagramFor,
  portraitLayout,
  portraitArea,
  limits,
} from '../src/diagram.ts'
import { kinds, makeProject, checkProject } from '../src/model.ts'

const node = (i, extra = {}) => ({
  id: 'n' + i,
  item: 'rack',
  hue: 'purple',
  x: 100 + (i % 10) * 140,
  y: 150 + Math.floor(i / 10) * 180,
  scale: 0.5,
  label: 'Düğüm ' + i,
  ...extra,
})
const chain = (n) => ({
  v: 1,
  nodes: Array.from({ length: n }, (_, i) => node(i)),
  edges: Array.from({ length: Math.max(0, n - 1) }, (_, i) => ({ from: 'n' + i, to: 'n' + (i + 1) })),
})

test('every scene kind has a valid preset', () => {
  for (const kind of kinds) assert.equal(diagramError(preset(kind)), '', kind)
  assert.equal(preset('text').nodes.length, 0)
})

test('presets keep the special routes of their kinds', () => {
  assert.deepEqual(preset('cache').edges, [
    { from: 'n0', to: 'n1' },
    { from: 'n0', to: 'n2' },
  ])
  assert.deepEqual(preset('miss').edges[0], { from: 'n1', to: 'n0' })
  const open = preset('open')
  assert.equal(open.edges[1].blocked, true)
  assert.equal(open.nodes[2].faded, true)
  assert.equal(preset('breaker').edges[1].blocked, undefined)
  assert.deepEqual(
    preset('cluster').edges.map((e) => e.from),
    ['n0', 'n1', 'n1'],
  )
})

test('a scene uses its own diagram before the preset', () => {
  const own = chain(5)
  assert.equal(diagramFor({ kind: 'flow' }).nodes.length, 3)
  assert.equal(diagramFor({ kind: 'flow', diagram: own }), own)
})

test('limits: 40 nodes and 80 edges', () => {
  assert.equal(diagramError(chain(limits.nodes)), '')
  assert.notEqual(diagramError(chain(limits.nodes + 1)), '')
  const many = chain(20)
  many.edges = Array.from({ length: limits.edges }, (_, i) => ({
    from: 'n' + (i % 19),
    to: 'n' + ((i % 19) + 1),
  }))
  assert.equal(diagramError(many), '')
  many.edges.push({ from: 'n0', to: 'n1' })
  assert.notEqual(diagramError(many), '')
})

test('invalid definitions are rejected with a readable reason', () => {
  const dup = chain(2)
  dup.nodes[1].id = 'n0'
  assert.match(diagramError(dup), /Aynı düğüm/)
  const dangling = chain(2)
  dangling.edges.push({ from: 'n0', to: 'yok' })
  assert.match(diagramError(dangling), /olmayan bir düğüme/)
  const self = chain(2)
  self.edges = [{ from: 'n1', to: 'n1' }]
  assert.match(diagramError(self), /kendine/)
  assert.notEqual(diagramError({ ...chain(2), v: 2 }), '')
  assert.notEqual(diagramError({ ...chain(1), nodes: [node(0, { hue: '#ff0000' })] }), '')
  assert.notEqual(
    diagramError({ ...chain(1), nodes: [node(0, { label: 'x'.repeat(limits.label + 1) })] }),
    '',
  )
  assert.notEqual(diagramError({ ...chain(1), nodes: [node(0, { x: 2000 })] }), '')
  assert.notEqual(diagramError({ ...chain(2), portrait: [{ x: 1, y: 1, scale: 1 }] }), '')
})

test('old backups without a diagram still parse', () => {
  assert.equal(diagramSchema.optional().safeParse(undefined).success, true)
})

test('derived portrait layout stays inside the 9:16 drawing area', () => {
  for (const n of [5, 12, 40]) {
    const layout = portraitLayout(chain(n))
    assert.equal(layout.length, n)
    for (const p of layout) {
      assert.ok(p.x >= portraitArea.left && p.x <= portraitArea.right, 'x ' + p.x)
      assert.ok(p.y >= portraitArea.top && p.y <= portraitArea.bottom, 'y ' + p.y)
      assert.ok(p.scale >= 0.3 && p.scale <= 2)
    }
  }
  // A left-to-right flow reads top to bottom.
  const flow = portraitLayout(chain(6))
  assert.ok(flow.every((p, i) => i === 0 || p.y > flow[i - 1].y))
  // Hand-placed positions win.
  const own = {
    ...chain(5),
    portrait: Array.from({ length: 5 }, (_, i) => ({ x: 450, y: 300 + i * 200, scale: 0.6 })),
  }
  assert.deepEqual(portraitLayout(own), own.portrait)
})

test('project check rejects an invalid diagram and checks diagram labels', () => {
  const p = makeProject('Diyagram', {
    scenes: [{ kind: 'flow', title: 'Sahne', seconds: 10, notes: '' }],
    cards: [],
  })
  p.scenes[0].diagram = chain(3)
  assert.equal(checkProject(p, ''), '')
  p.scenes[0].diagram = { ...chain(3), edges: [{ from: 'n0', to: 'n9' }] }
  assert.match(checkProject(p, ''), /Diyagram/)
  p.scenes[0].diagram = chain(3)
  p.scenes[0].diagram.nodes[1].label = 'Ayşe Yılmaz'
  assert.match(checkProject(p, 'Ayşe Yılmaz'), /Diyagram/)
})

test('node library: ten parts and two states, all in the schema', async () => {
  const { items, states, sample, stateNames } = await import('../src/diagram.ts')
  assert.deepEqual([...items].sort(), [
    'clock',
    'data',
    'laptop',
    'load',
    'lock',
    'queue',
    'rack',
    'redis',
    'user',
    'worker',
  ])
  assert.deepEqual([...states], ['slow', 'fail'])
  // States are written out too, not shown by colour alone.
  assert.match(stateNames.fail, /hata/)
  assert.match(stateNames.slow, /yavaş/)
  const s = sample()
  assert.equal(diagramError(s), '')
  assert.deepEqual(new Set(s.nodes.map((n) => n.item)).size, items.length)
  assert.ok(s.nodes.some((n) => n.state === 'slow') && s.nodes.some((n) => n.state === 'fail'))
  assert.notEqual(diagramError({ ...chain(1), nodes: [node(0, { state: 'down' })] }), '')
})

test('labels do not overlap in presets or the sample, in either format', async () => {
  const { labelOverlaps, sample } = await import('../src/diagram.ts')
  for (const kind of kinds)
    for (const vertical of [false, true])
      for (const status of [false, true])
        assert.deepEqual(labelOverlaps(preset(kind), vertical, status), [], kind + ' ' + vertical)
  assert.deepEqual(labelOverlaps(sample(), false), [])
  assert.deepEqual(labelOverlaps(sample(), true), [])
})

test('the readability audit reports overlapping node labels', async () => {
  const { audit } = await import('../src/readability.ts')
  const crowded = {
    v: 1,
    nodes: [
      node(0, { x: 400, y: 450, label: 'Sipariş servisi' }),
      node(1, { x: 470, y: 450, label: 'Ödeme servisi' }),
    ],
    edges: [{ from: 'n0', to: 'n1' }],
  }
  const scene = { id: 'a', kind: 'flow', title: 'Kısa', seconds: 10, notes: '', diagram: crowded }
  const found = audit([scene]).filter((f) => /etiketleri çakışıyor/.test(f.text))
  assert.deepEqual(
    found.map((f) => f.aspect),
    ['16:9'],
  )
  assert.equal(
    audit([{ ...scene, diagram: undefined }]).filter((f) => /çakışıyor/.test(f.text)).length,
    0,
  )
})

test('both channel styles keep node labels and state colours readable', async () => {
  const { themes, lowContrast } = await import('../src/theme.ts')
  for (const t of Object.values(themes)) assert.deepEqual(lowContrast(t), [], t.name)
})
