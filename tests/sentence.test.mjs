import { test } from 'node:test'
import assert from 'node:assert/strict'
import { replaceRange, duration, chapters, subtitles } from '../src/model.ts'

const voice = new Blob(['original'])
const scene = () => ({
  id: 's',
  kind: 'flow',
  title: 'Sipariş',
  notes: '',
  seconds: 12,
  voice,
  trim: 0.5,
  gain: 1,
  cues: [
    { from: 0, to: 3, text: 'Birinci cümle.' },
    { from: 3, to: 7, text: 'Hatalı cümle.' },
    { from: 7, to: 10, text: 'Son cümle.' },
  ],
  marks: [
    { id: 'a', type: 'request', t: 1 },
    { id: 'b', type: 'retry', t: 8 },
  ],
})
// Absolute time in the video of every mark, scene by scene.
const absolute = (ss) => {
  let t = 0
  return ss.flatMap((s) => {
    const r = (s.marks ?? []).map((m) => Math.round((t + m.t) * 1000) / 1000)
    t += s.seconds
    return r
  })
}
test('a reading two seconds shorter moves the first later mark exactly two seconds earlier', () => {
  const ss = [
    scene(),
    {
      id: 'n',
      kind: 'db',
      title: 'Sonraki',
      notes: '',
      seconds: 5,
      marks: [{ id: 'c', type: 'request', t: 1 }],
    },
  ]
  const reading = { voice: new Blob(['new']), seconds: 2 }
  const r = replaceRange(ss, 0, 3, 7, reading)
  assert.equal(r.delta, -2)
  assert.deepEqual(absolute(ss), [1, 8, 13])
  assert.deepEqual(absolute(r.scenes), [1, 6, 11])
  assert.equal(duration(r.scenes), duration(ss) - 2)
  // The original recording is reused, never rewritten.
  assert.equal(r.scenes[0].voice, voice)
  assert.equal(r.scenes[2].voice, voice)
  assert.equal(r.scenes[2].trim, 7.5)
  assert.equal(r.scenes[1].voice, reading.voice)
  assert.deepEqual(r.scenes[1].cues, [{ from: 0, to: 2, text: 'Hatalı cümle.' }])
  // Captions after the cut follow the same shift.
  assert.match(subtitles(r.scenes, false), /00:00:05,000 --> 00:00:08,000\nSon cümle\./)
  assert.equal(
    chapters({ name: 'V', scenes: r.scenes }),
    'V\n\n00:00 Sipariş\n00:03 Sipariş\n00:05 Sipariş\n00:10 Sonraki',
  )
})
test('a cut removes only the range and reports what it touches', () => {
  const r = replaceRange([scene()], 0, 2.5, 8.5)
  assert.equal(r.delta, -6)
  assert.equal(r.scenes.length, 2)
  assert.deepEqual(
    r.conflicts.split.map((c) => c.text),
    ['Birinci cümle.', 'Son cümle.'],
  )
  assert.deepEqual(
    r.conflicts.marks.map((m) => m.id),
    ['b'],
  )
  assert.deepEqual(absolute(r.scenes), [1])
})
test('ranges at the scene edges and empty ranges', () => {
  assert.equal(replaceRange([scene()], 0, 3, 3), null)
  const start = replaceRange([scene()], 0, 0, 3)
  assert.equal(start.scenes.length, 1)
  assert.equal(start.scenes[0].trim, 3.5)
  const end = replaceRange([scene()], 0, 10, 12)
  assert.equal(end.scenes.length, 1)
  assert.equal(end.scenes[0].seconds, 10)
})
