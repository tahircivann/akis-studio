import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eventState, eventIssues, markSchema, nextEvent, typedCount, typing } from '../src/marks.ts'
import { termCols, termRows, termRowsFit, wrapSpans, wrappedRows, exitText } from '../src/terminal.ts'
import { checkProject } from '../src/model.ts'
import { audit } from '../src/readability.ts'
import { zones } from '../src/diagram.ts'
import { fromYaml, toYaml } from '../src/yaml.ts'

const ok = (m) => markSchema.safeParse(m).success
const session = () => [
  { id: 't1', type: 'term', t: 1, line: 'cmd', text: 'temizle --kuru --manifest sayim.json' },
  { id: 't2', type: 'term', t: 2.5, line: 'out', text: 'Analitik depo · 1.240 satır' },
  { id: 't3', type: 'term', t: 3, line: 'ask', text: 'Ortam adını yaz:', reply: 'uretim' },
  { id: 't4', type: 'term', t: 5, line: 'exit', value: 0 },
]
const text = (rows) => rows.map((r) => r.spans.map((s) => s.text).join(''))

test('S36: terminal lines in the schema', () => {
  for (const m of session()) assert.ok(ok(m), m.id)
  assert.equal(ok({ id: 'x', type: 'term', t: 1, text: 'ls' }), false, 'needs a kind')
  assert.equal(ok({ id: 'x', type: 'term', t: 1, line: 'cmd' }), false, 'needs text')
  assert.equal(ok({ id: 'x', type: 'term', t: 1, line: 'exit' }), false, 'needs a code')
  assert.equal(ok({ id: 'x', type: 'term', t: 1, line: 'cmd', text: 'x'.repeat(121) }), false)
  assert.ok(ok({ id: 'x', type: 'term', t: 1, line: 'cmd', text: 'x'.repeat(120) }))
})

test('S36: commands are typed at a fixed pace, answers after a pause, all a pure function of time', () => {
  // 30 characters a second, and a long line never takes more than 1.2 s.
  assert.equal(typedCount('abcdef', 0.1), 3)
  assert.equal(typedCount('abcdef', 5), 6)
  assert.equal(typedCount('x'.repeat(120), typing.longest), 120)
  const m = session()
  // Before the first command the prompt is already there.
  assert.equal(eventState(m, 0.5).cursor, 'prompt')
  assert.equal(eventState([], 0.5).cursor, null)
  const a = eventState(m, 1.5)
  assert.equal(a.term.length, 1)
  assert.ok(a.term[0].shown > 0 && a.term[0].shown < a.term[0].text.length)
  assert.equal(a.cursor, 'end')
  // A question shows at once; its answer starts half a second later.
  assert.equal(eventState(m, 3.2).term[2].replyShown, 0)
  assert.equal(eventState(m, 4).term[2].replyShown, 'uretim'.length)
  // After the exit code a fresh prompt waits.
  const end = eventState(m, 6)
  assert.equal(end.cursor, 'prompt')
  assert.deepEqual(text(termRows(end.term, end.cursor, false)), [
    '$ temizle --kuru --manifest sayim.json',
    'Analitik depo · 1.240 satır',
    'Ortam adını yaz: uretim',
    exitText(0),
    '$ ',
  ])
  // Output never shows a cursor; same input in any order gives the same state.
  assert.equal(eventState(m, 2.6).cursor, null)
  assert.deepEqual(eventState(m, 3.4), eventState(m.slice().reverse(), 3.4))
  // typed: false shows the whole command at once.
  const instant = [{ ...m[0], typed: false }]
  assert.equal(eventState(instant, 1).term[0].shown, m[0].text.length)
  assert.equal(exitText(2), '✕ çıkış kodu 2')
})

test('S36: long lines wrap with an indent and only the newest rows stay on screen', () => {
  const cols = termCols(true)
  const rows = wrapSpans([{ text: 'a'.repeat(cols + 5), tone: 'out' }], cols)
  assert.equal(rows.length, 2)
  assert.equal(rows[1][0].text.startsWith('  '), true)
  assert.equal(wrappedRows({ line: 'cmd', text: 'x'.repeat(cols * 3), reply: '', value: 0 }, true), 4)
  const many = Array.from({ length: 30 }, (_, i) => ({
    id: 'o' + i,
    type: 'term',
    t: i / 10,
    line: 'out',
    text: 'satır ' + i,
  }))
  const st = eventState(many, 10)
  const shown = text(termRows(st.term, st.cursor, true))
  assert.equal(shown.length, termRowsFit(true))
  assert.equal(shown.at(-1), 'satır 29')
  // 9:16 keeps the type large enough for a 360 px phone: 28 / 900 * 360 ≥ 11 px.
  assert.ok((28 / 900) * 360 >= 11)
})

test('S36: notes on edges, with a tone, up to 80 characters', () => {
  assert.ok(
    ok({ id: 'n', type: 'note', t: 1, from: 'tool', to: 'iam', text: 'x'.repeat(80), tone: 'danger' }),
  )
  assert.equal(ok({ id: 'n', type: 'note', t: 1, text: 'yer yok' }), false)
  assert.equal(ok({ id: 'n', type: 'note', t: 1, node: 'a', text: 'x', tone: 'loud' }), false)
  const m = [
    { id: 'a', type: 'note', t: 1, from: 'tool', to: 'iam', text: 'Kimlik süresi dolarsa araç durur' },
    { id: 'b', type: 'note', t: 1, node: 'tool', text: 'Önce say', tone: 'info' },
  ]
  const st = eventState(m, 2)
  assert.deepEqual(
    st.notes.map((n) => [n.node, n.edge, n.tone]),
    [
      ['', { from: 'tool', to: 'iam' }, 'warn'],
      ['tool', null, 'info'],
    ],
  )
  // An empty note on the same edge takes it away.
  assert.equal(
    eventState([...m, { id: 'c', type: 'note', t: 3, from: 'tool', to: 'iam', text: '' }], 4).notes
      .length,
    1,
  )
  const d = zones()
  assert.deepEqual(
    eventIssues([{ id: 'x', type: 'note', t: 1, from: 'tool', to: 'db', text: 'x' }], d),
    ['Not · tool → db bağlantısı yok'],
  )
  assert.deepEqual(eventIssues(m, d), [])
})

test('S36: shortcut, privacy and readability', () => {
  const d = zones()
  const first = nextEvent('term', [], d, 1, 'a')
  assert.deepEqual([first.line, first.text], ['cmd', 'komut'])
  assert.equal(nextEvent('term', [first], d, 2, 'b').line, 'out')
  assert.equal(nextEvent('term', [], { nodes: [], edges: [] }, 1, 'c').line, 'cmd', 'needs no diagram')

  const project = (marks, extra = {}) => ({
    id: 'p',
    name: 'Terminal',
    scenes: [
      { id: 's', kind: 'flow', title: 'Sil', seconds: 8, notes: '', diagram: d, marks, ...extra },
    ],
    cards: [],
  })
  // Paths and flags are normal in a command; a key is not.
  assert.equal(checkProject(project(session()), ''), '')
  assert.equal(
    checkProject(
      project([{ id: 'p', type: 'term', t: 1, line: 'cmd', text: 'ls ./depo/tablolar --uzun' }]),
      '',
    ),
    '',
  )
  assert.match(
    checkProject(
      project([
        { id: 'k', type: 'term', t: 1, line: 'cmd', text: 'export TOKEN=ghp_abcdefghijklmnop1234' },
      ]),
      '',
    ),
    /Sahne 1 · Terminal · /,
  )
  assert.match(
    checkProject(
      project([{ id: 'k', type: 'term', t: 1, line: 'ask', text: 'Ortam:', reply: 'gizliproje' }]),
      'gizliproje',
    ),
    /Terminal · Yasaklı/,
  )
  // A note still goes through the general check: no addresses on screen.
  assert.match(
    checkProject(project([{ id: 'n', type: 'note', t: 1, node: 'tool', text: 'www.ornek.dev' }]), ''),
    /İşaret/,
  )

  const scene = (marks, extra = {}) => ({ ...project(marks, extra).scenes[0], look: 'gece' })
  const long = [{ id: 'l', type: 'term', t: 1, line: 'cmd', text: 'x'.repeat(termCols(true) * 3) }]
  assert.ok(
    audit([scene(long)]).some(
      (f) => f.aspect === '9:16' && f.text.startsWith('Terminal satırı 4 satıra'),
    ),
  )
  assert.ok(audit([scene(session())]).every((f) => !f.text.startsWith('Terminal')))
  const both = audit([
    scene(session(), {
      code: { lang: 'ts', text: 'a()', links: [], zoom: true, first: 0, layout: 'stack' },
    }),
  ])
  assert.ok(both.some((f) => f.text.startsWith('Kod paneli ve terminal aynı sahnede')))
  const wordy = [{ id: 'n', type: 'note', t: 1, node: 'tool', text: 'kelime '.repeat(11).trim() }]
  assert.ok(
    audit([scene(wordy)]).some(
      (f) => f.aspect === '9:16' && f.text.startsWith('Not iki satıra sığmıyor'),
    ),
  )
})

test('S36: YAML short forms for terminal lines and notes', () => {
  const text = [
    'name: Terminal',
    'scenes:',
    '  - title: Kuru çalıştır',
    '    kind: flow',
    '    seconds: 8',
    '    diagram:',
    '      nodes:',
    '        - { id: a, label: Araç, x: 400, y: 450 }',
    '        - { id: b, label: Depo, x: 1200, y: 450 }',
    '      edges: [a -> b]',
    '    events:',
    '      - { t: 0.5, cmd: "temizle --kuru" }',
    '      - { t: 1.5, out: 1240 }',
    '      - { t: 2, ask: "Ortam adını yaz:", reply: uretim, typed: false }',
    '      - { t: 3, exit: 1 }',
    '      - { t: 3, note: a -> b, text: Sayılar farklıysa durur, tone: danger }',
    '      - { t: 4, note: b, text: Geri gelmez }',
    '',
  ].join('\n')
  const r = fromYaml(text, new Map())
  assert.ok(r.ok, JSON.stringify(r.issues))
  const marks = r.project.scenes[0].marks
  assert.deepEqual(
    marks.map((m) => [m.type, m.line ?? m.node ?? m.from, m.text ?? m.value]),
    [
      ['term', 'cmd', 'temizle --kuru'],
      ['term', 'out', '1240'],
      ['term', 'ask', 'Ortam adını yaz:'],
      ['term', 'exit', 1],
      ['note', 'a', 'Sayılar farklıysa durur'],
      ['note', 'b', 'Geri gelmez'],
    ],
  )
  assert.equal(marks[2].typed, false)
  assert.equal(marks[4].to, 'b')
  const back = toYaml(r.project).text
  assert.match(back, /cmd: temizle --kuru/)
  assert.match(back, /exit: 1/)
  assert.match(back, /note: a -> b, text: Sayılar farklıysa durur, tone: danger/)
  assert.equal(toYaml(fromYaml(back, new Map()).project).text, back)
})
