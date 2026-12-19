import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse } from 'yaml'
import { toYaml, fromYaml, sceneAt, voiceName } from '../src/yaml.ts'
import { projectSchema, assemble } from '../src/projectschema.ts'
import { makeProject, draft, checkProject } from '../src/model.ts'
import { zones, rush } from '../src/diagram.ts'
import { backoffMarks } from '../src/marks.ts'

// A project that uses every part of the format.
function rich() {
  const p = makeProject('Güvenli silme', draft('Güvenli silme', 'Giriş | bir iki üç\nAkış | dört beş'))
  p.theme = 'kontrast'
  p.cards = [
    { q: 'Neden kuru çalıştırma?', a: 'Etkiyi önce görmek için.', level: 2, due: 1700000000000 },
  ]
  const [a, b] = p.scenes
  Object.assign(a, {
    seconds: 12,
    sim: true,
    theme: 'gece',
    trim: 0.5,
    gain: 1.2,
    voice: new Blob(['ses'], { type: 'audio/webm' }),
    cues: [
      { from: 0, to: 2, text: 'Önce bakalım.' },
      { from: 2, to: 4.5, text: 'Sonra silelim.' },
    ],
    diagram: zones(),
    marks: [
      { id: 'f', type: 'focus', t: 0.5, node: 'tool' },
      { id: 's', type: 'send', t: 1, from: 'tool', to: 'iam', text: 'kimlik' },
      { id: 'n', type: 'note', t: 2, node: 'tool', text: 'Kuru çalıştır' },
      { id: 'c', type: 'count', t: 3, text: 'Satır', value: 1240 },
      { id: 'x', type: 'state', t: 4, node: 'db', state: 'ok' },
      { id: 'z', type: 'focus', t: 5 },
    ],
  })
  Object.assign(b, { kind: 'flow', seconds: 9, diagram: rush(), marks: backoffMarks() })
  return p
}
// Ids are made up again on import; everything else must come back as it was.
const comparable = (p) => ({
  ...p,
  id: undefined,
  updated: undefined,
  scenes: p.scenes.map((s) => ({
    ...s,
    id: undefined,
    voice: s.voice && s.voice.type,
    demo: s.demo && { ...s.demo, video: s.demo.video.type },
    marks: s.marks?.map((m) => ({ ...m, id: undefined })).sort((x, y) => x.t - y.t),
  })),
})
const strip = (o) => JSON.parse(JSON.stringify(o))

test('S38: export then import gives the same project, and the same text again', () => {
  const p = rich()
  const { text, media } = toYaml(p)
  assert.deepEqual([...media.keys()], [voiceName(0, 'audio/webm')])
  const r = fromYaml(text, media)
  assert.ok(r.ok, JSON.stringify(r.issues))
  assert.deepEqual(strip(comparable(r.project)), strip(comparable(p)))
  assert.equal(r.project.scenes[0].voice, p.scenes[0].voice)
  assert.equal(toYaml(r.project).text, text)
  // The file is plain YAML that other tools can read.
  const plain = parse(text)
  assert.equal(plain.scenes[0].voice, 'ses-01.webm')
  assert.deepEqual(plain.scenes[0].events[1], { t: 1, send: 'tool -> iam', text: 'kimlik' })
  assert.deepEqual(plain.scenes[1].events[0], { t: 0, type: 'request' })
})

test('S38: short forms for events, edges and nodes', () => {
  const text = `
name: Elle yazıldı
scenes:
  - title: İki adım
    kind: flow
    seconds: 6
    diagram:
      nodes:
        - { id: a, x: 400, y: 450, label: Araç }
        - { id: b, item: data, x: 1100, y: 450, label: Depo }
      edges:
        - a -> b
    events:
      - { t: 0.5, focus: a }
      - { t: 1, send: a → b }
      - { t: 2, state: b }
      - { t: 3, note: b, text: Bitti }
      - { t: 4, count: Satır, value: 3 }
      - { t: 5, focus: null }
`
  const r = fromYaml(text)
  assert.ok(r.ok, JSON.stringify(r.issues))
  const s = r.project.scenes[0]
  assert.equal(s.notes, '')
  assert.deepEqual(s.diagram.edges, [{ from: 'a', to: 'b' }])
  assert.deepEqual(
    [s.diagram.nodes[0].item, s.diagram.nodes[0].hue, s.diagram.nodes[0].scale],
    ['rack', 'blue', 0.6],
  )
  assert.deepEqual(
    s.marks.map(({ id, ...m }) => (assert.ok(id), m)),
    [
      { t: 0.5, type: 'focus', node: 'a' },
      { t: 1, type: 'send', from: 'a', to: 'b' },
      { t: 2, type: 'state', node: 'b', state: 'ok' },
      { t: 3, type: 'note', node: 'b', text: 'Bitti' },
      { t: 4, type: 'count', text: 'Satır', value: 3 },
      { t: 5, type: 'focus' },
    ],
  )
  assert.equal(r.project.cards.length, 0)
})

test('S38: every problem is reported in Turkish with its line, nothing is half applied', () => {
  const lines = (text) => {
    const r = fromYaml(text)
    assert.equal(r.ok, false)
    return r.issues.map((i) => i.line + ' ' + i.text)
  }
  const head = 'name: X\nscenes:\n  - title: A\n    kind: flow\n'
  // Wrong value type.
  assert.match(lines(head + '    seconds: on\n')[0], /^5 Sahne 1 · seconds · Geçersiz değer/)
  // Unknown event, event past the end, wrong node, broken arrow.
  const issues = lines(
    head +
      '    seconds: 5\n    events:\n' +
      '      - { t: 1, wave: n0 }\n' +
      '      - { t: 9, focus: n0 }\n' +
      '      - { t: 2, send: n0 => n1 }\n',
  )
  assert.equal(issues.length, 3, issues.join('\n'))
  assert.match(issues[0], /^7 Sahne 1 · olay 1 · Olay türü anlaşılamadı/)
  assert.match(issues[1], /^8 Sahne 1 · olay 2 · t · Olay sahne bittikten sonra/)
  assert.match(issues[2], /^9 Sahne 1 · olay 3 · Veri akışı "kaynak -> hedef"/)
  // A node the diagram does not have.
  assert.match(
    lines(head + '    seconds: 5\n    events:\n      - { t: 1, focus: hayalet }\n')[0],
    /^7 .*"hayalet" düğümü yok/,
  )
  // YAML syntax and repeated keys.
  assert.match(lines('name: X\nscenes: [\n')[0], /YAML okunamadı/)
  assert.match(lines(head + '    seconds: 5\n    seconds: 6\n')[0], /^6 YAML okunamadı/)
  assert.match(lines('name: X\n')[0], /"scenes"/)
  // A diagram error points into the diagram.
  assert.match(
    lines(head + '    seconds: 5\n    diagram:\n      nodes: []\n      edges:\n        - a -> b\n')[0],
    /Sahne 1 · diagram/,
  )
})

test('S38: recordings are named; a missing one is dropped, or refused for backups', () => {
  const p = rich()
  const { text } = toYaml(p)
  const loose = fromYaml(text)
  assert.ok(loose.ok)
  assert.deepEqual(loose.missing, ['ses-01.webm'])
  assert.equal(loose.project.scenes[0].voice, undefined)
  const strict = fromYaml(text, new Map(), { strict: true })
  assert.equal(strict.ok, false)
  assert.match(strict.issues[0].text, /Dosya bulunamadı: ses-01\.webm/)
  // Keeping the project id lets the editor apply the text to the open project.
  const kept = fromYaml(text, toYaml(p).media, { keep: p })
  assert.equal(kept.project.id, p.id)
})

test('S38: old JSON backups still open the same way', () => {
  const p = rich()
  const data = {
    ...p,
    scenes: p.scenes.map((s) => ({ ...s, voice: s.voice?.type })),
  }
  const parsed = projectSchema.parse(JSON.parse(JSON.stringify(data)))
  const back = assemble(parsed, (i, kind) =>
    i === 0 && kind === 'audio' ? p.scenes[0].voice : undefined,
  )
  assert.deepEqual(strip(comparable(back)), strip(comparable(p)))
})

test('S38: imported text goes through the privacy check, and the cursor picks the scene', () => {
  const text =
    'name: X\nscenes:\n  - title: A\n    kind: flow\n    seconds: 5\n    notes: Ayşe Yılmaz\n  - title: B\n    kind: db\n    seconds: 5\n'
  const r = fromYaml(text)
  assert.ok(r.ok)
  assert.match(checkProject(r.project, 'Ayşe Yılmaz'), /Notlar/)
  assert.equal(sceneAt(text, text.indexOf('title: A')), 0)
  assert.equal(sceneAt(text, text.indexOf('kind: db')), 1)
})

test('S38: the README example stays valid', async () => {
  const { readFileSync } = await import('node:fs')
  const example = readFileSync('README.md', 'utf8').split('```yaml\n')[1].split('```')[0]
  const r = fromYaml(example)
  assert.ok(r.ok, JSON.stringify(r.issues))
  assert.deepEqual(r.missing, ['ses-01.webm'])
  assert.equal(r.project.scenes[0].marks.length, 8)
  assert.ok(r.project.scenes[0].marks.some((m) => m.type === 'camera' && m.node === 'db'))
})
