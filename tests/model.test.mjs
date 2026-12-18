import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  at,
  duration,
  lessons,
  makeProject,
  draft,
  risk,
  storySchema,
  review,
  checkProject,
} from '../src/model.ts'
test('ready-made lessons are safe and valid', () => {
  for (const [name, story] of Object.entries(lessons)) {
    const p = makeProject(name, storySchema.parse(story))
    assert.equal(checkProject(p, ''), '')
    assert.equal(new Set(p.scenes.map((s) => s.id)).size, p.scenes.length)
  }
})
test('scrubbing at a scene boundary and at the end', () => {
  const ss = [{ seconds: 4 }, { seconds: 1 }, { seconds: 3 }]
  assert.deepEqual(at(ss, 4), { index: 1, offset: 0, start: 4 })
  assert.deepEqual(at(ss, duration(ss)), { index: 2, offset: 3, start: 5 })
})
test('privacy filter normalizes punctuation and case', () => {
  assert.ok(risk('Ö r-n.e.K A D', 'örnekad'))
  for (const s of [
    'user@example.org',
    '10.123.99.23',
    'https://x.dev',
    'token=secret',
    '/internal/api',
  ])
    assert.ok(risk(s))
  assert.ok(risk('Örnek bilgi', 'örNek, diğer'))
  assert.equal(risk('HTTP istekleri neden tekrarlanır?'), '')
})
test('offline drafts do not call a model', () => {
  const lesson = draft('Konu', 'Katman | Redis örneği\nVeri | SQL seçimi')
  assert.deepEqual(
    lesson.scenes.map((s) => s.kind),
    ['cache', 'db'],
  )
  assert.equal(lesson.scenes[0].title, 'Katman')
  assert.equal(lesson.cards.length, 2)
})
test('review schedules use days, and failed cards reset', () => {
  const first = review({ level: 0, due: 0 }, true, 0)
  assert.equal(first.due, 86400000)
  assert.equal(review(first, true, 0).due, 3 * 86400000)
  assert.equal(review(first, false, 0).due, 0)
})
test('a split keeps the audio source, moves the trim point and preserves total length', async () => {
  const { splitScene, chapters } = await import('../src/model.ts')
  const p = makeProject('Video', draft('Video', 'Giriş | Hızlı okuma'))
  p.scenes[0].voice = new Blob(['example'])
  p.scenes[0].trim = 0.25
  const ss = splitScene(p.scenes, 0, 3.8)
  assert.equal(duration(ss), duration(p.scenes))
  assert.equal(ss[1].voice, ss[0].voice)
  assert.equal(ss[1].trim, 4.05)
  assert.equal(chapters({ ...p, scenes: ss }), 'Video\n\n00:00 Giriş\n00:03 Giriş')
})
test('fractional positions, clipped captions and subtitle offsets', async () => {
  const { subtitles, clipCues, timecode, tick } = await import('../src/model.ts')
  const cues = clipCues(
    [
      { from: 0.1, to: 2.5, text: 'API & SQL' },
      { from: 3, to: 5, text: 'Devam' },
    ],
    0.3,
    1.7,
  )
  assert.deepEqual(cues, [{ from: 0, to: 1.7, text: 'API & SQL' }])
  const ss = [{ seconds: 0.1 }, { seconds: 0.2 }, { seconds: 1.7, cues }]
  assert.equal(at(ss, 0.3).index, 2)
  assert.equal(tick(2.42), 2.4)
  assert.equal(timecode(3661.235), '01:01:01,235')
  assert.match(subtitles(ss, false), /00:00:00,300 --> 00:00:02,000\nAPI &amp; SQL/)
  assert.match(subtitles(ss, true), /^WEBVTT\n\n00:00:00.300/)
})
test('undo restores the original blob, coalesces typing and clears redo after branching', async () => {
  const { EditHistory } = await import('../src/history.ts')
  const h = new EditHistory()
  const one = { project: { scenes: [{ voice: new Blob(['clip']) }] }, pos: 0 }
  const two = { project: { scenes: [] }, pos: 2 }
  h.push(one, 'notes', 0)
  h.push(two, 'notes', 400)
  assert.equal(h.past.length, 1)
  assert.equal(h.step(two), one)
  assert.equal(h.step(one, true), two)
  h.step(two)
  h.push(one)
  assert.equal(h.step(two, true), undefined)
})
test('review queue spans projects and tracks failed attempts', async () => {
  const { dueCards } = await import('../src/model.ts')
  const failed = review({ level: 2, due: 0 }, false, 30)
  assert.equal(failed.misses, 1)
  assert.deepEqual(
    dueCards(
      [
        { id: 'A', cards: [failed] },
        { id: 'B', cards: [{ due: 31 }, { due: 20 }] },
      ],
      30,
    ).map((c) => c.id),
    ['B', 'A'],
  )
})
test('subtitle risks and repeated model questions are blocked', async () => {
  const { qualityWarning } = await import('../src/generate.ts')
  const p = makeProject('Video', draft('Video', 'A\nB'))
  p.scenes[0].cues = [{ from: 0, to: 1, text: 'https://example.org' }]
  assert.ok(checkProject(p, ''))
  p.cards[0].q = p.cards[1].q
  assert.ok(qualityWarning(p))
})
test('a split divides the cue without drift at a fractional scene boundary', async () => {
  const { splitScene, subtitles } = await import('../src/model.ts')
  const ss = splitScene([{ seconds: 3.3, cues: [{ from: 0.4, to: 3.3, text: 'İstek' }] }], 0, 1.1)
  assert.deepEqual(
    ss.map((s) => s.cues),
    [[{ from: 0.4, to: 1.1, text: 'İstek' }], [{ from: 0, to: 2.2, text: 'İstek' }]],
  )
  assert.match(subtitles(ss, false), /00:00:01,100 --> 00:00:03,300/)
})
test('brief mode maps five fields into a bounded Turkish lesson and distinct interview cards', async () => {
  const { assemble, qualityWarning } = await import('../src/generate.ts')
  const s = assemble('İstek kotası', {
    problem: 'Yoğun trafik.',
    solution: 'Sınırla.\n| Yeni sahne açma.',
    example: 'Bir dakikada on çağrı.',
    tradeoff: 'Bekleme süresi.',
    metric: 'Reddedilen istekler.',
  })
  assert.equal(s.scenes.length, 3)
  assert.equal(s.scenes[1].kind, 'limit')
  assert.equal(s.cards.length, 5)
  assert.equal(qualityWarning(s), '')
  assert.throws(() => assemble('Konu', {}))
})
test('a transcription ending early flags audible regions and ignores silence', async () => {
  const { activeTicks, uncoveredSound } = await import('../src/coverage.ts')
  const pcm = new Float32Array(48000)
  pcm.fill(0.12, 32000, 41600)
  const ticks = activeTicks(pcm)
  assert.equal(uncoveredSound(ticks, [{ from: 0, to: 1 }], 3), 2)
  assert.equal(
    uncoveredSound(
      ticks,
      [
        { from: 0, to: 1 },
        { from: 2, to: 3 },
      ],
      3,
    ),
    null,
  )
  assert.equal(uncoveredSound([], [], 3), null)
})
test('private text never appears in diagnostics, even across scenes and cues', async () => {
  const { riskAcross } = await import('../src/model.ts')
  const p = makeProject('Giriş', draft('Video', 'A\nB'))
  const extra = 'Ihlamur Adası'
  const testField = (object, key, value) => {
    const old = object[key]
    object[key] = value
    const warn = checkProject(p, extra)
    assert.ok(warn)
    assert.doesNotMatch(warn, /ihlamur|adası|ih-la|uydurma/i)
    object[key] = old
  }
  testField(p, 'name', 'İH-LA MUR ADASI')
  testField(p.scenes[0], 'title', 'Ihlamur Adası')
  testField(p.scenes[1], 'code', { text: 'const api_key = "uydurma"', links: [] })
  testField(p.scenes[1], 'notes', 'to\u200bken=uydurma')
  testField(p.cards[0], 'a', '{"password":"uydurma"}')
  for (const pair of [
    ['Ihlamur', 'Adası'],
    ['htt', 'ps://example.org'],
    ['to', 'ken=uydurma'],
  ]) {
    assert.ok(riskAcross(pair, extra))
    pair.forEach((text, i) => (p.scenes[i].cues = [{ from: 0, to: 1, text }]))
    assert.ok(checkProject(p, extra))
  }
})
test('sensitive input is rejected before contacting a local model', async () => {
  const { generate } = await import('../src/generate.ts')
  await assert.rejects(
    generate('Konu', 'to\nken=uydurma', '', 'model', 5000, new AbortController().signal),
    /erişim bilgisi/,
  )
})

test('screen demo camera eases between in-bounds crops and keeps source time across splits', async () => {
  const { cameraFrame, demoTime } = await import('../src/demo.ts')
  const { splitScene } = await import('../src/model.ts')
  const camera = { enabled: true, from: { x: 0, y: 0 }, to: { x: 1, y: 1 }, start: 2, end: 6, zoom: 2 }
  assert.deepEqual(cameraFrame(1200, 600, 0, camera), { x: 0, y: 0, w: 600, h: 300 })
  assert.deepEqual(cameraFrame(1200, 600, 4, camera), { x: 300, y: 150, w: 600, h: 300 })
  assert.deepEqual(cameraFrame(1200, 600, 8, camera), { x: 600, y: 300, w: 600, h: 300 })
  assert.deepEqual(cameraFrame(1200, 600, 4, { ...camera, enabled: false }), {
    x: 0,
    y: 0,
    w: 1200,
    h: 600,
  })
  const demo = { video: new Blob(['demo']), duration: 10, offset: 1, camera }
  const [left, right] = splitScene(
    [{ id: 'demo', kind: 'text', title: 'Örnek', notes: '', seconds: 9, demo }],
    0,
    3,
  )
  assert.equal(right.demo.video, left.demo.video)
  assert.equal(demoTime(right.demo, 0), demoTime(left.demo, 3))
  assert.equal(demoTime(right.demo, 9), 10)
})
