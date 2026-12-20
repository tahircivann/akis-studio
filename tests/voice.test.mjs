import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  timeline,
  planned,
  warp,
  voiced,
  readWav,
  trimSilence,
  joinWav,
  lead,
  gap,
} from '../src/voice.ts'
import { pickVoice, languageNote, speak, voices } from '../src/voicebox.ts'
import { tone } from './wav.mjs'

test('S47: cümleler eşit duraklarla dizilir, sahne tam saniyeye yuvarlanır', () => {
  const { spans, seconds } = timeline([2, 1.5])
  assert.deepEqual(spans, [
    { from: lead, to: lead + 2 },
    { from: lead + 2 + gap, to: lead + 2 + gap + 1.5 },
  ])
  assert.equal(seconds, Math.ceil(spans[1].to + 0.7))
})

test('S47: WAV okunur, sessizlik kırpılır, birleşen sesin uzunluğu zaman çizelgesine uyar', () => {
  const p = readWav(tone(1, 0.4))
  assert.equal(p.rate, 24000)
  const t = trimSilence(p)
  assert.ok(Math.abs(t.samples.length / t.rate - 1.06) < 0.03, 'konuşma + 2×0,03 sn pay')
  const other = readWav(tone(0.5, 0.1, 48000))
  const { wav, lengths } = joinWav([t, trimSilence(other)])
  const joined = readWav(wav)
  assert.equal(joined.rate, 24000, 'ilk parçanın hızı')
  assert.ok(Math.abs(lengths[1] - 0.56) < 0.03, '48 kHz parça yeniden örneklenir')
  assert.equal(joined.samples.length / joined.rate, timeline(lengths).seconds)
  // Speech sits where the timeline says.
  const at = Math.round((timeline(lengths).spans[1].from + 0.2) * 24000)
  assert.ok(Math.abs(joined.samples[at]) > 0 || Math.abs(joined.samples[at + 3]) > 0)
  assert.throws(() => readWav(new Uint8Array(20)), /WAV değil/)
})

test('S47: hareketler cümleleriyle birlikte kayar, sıra ve sahne sınırı korunur', () => {
  const text = 'Birinci cümle kısa. İkinci cümle biraz daha uzun bir cümle. Üçüncü.'
  const old = planned(text, 10)
  assert.equal(old.length, 3)
  assert.ok(old[0] < old[1] && old[1] < old[2])
  const scene = {
    id: 'a',
    title: 'A',
    kind: 'flow',
    seconds: 10,
    notes: text,
    marks: [
      { id: 'm1', t: old[1] + 0.2, type: 'state', node: 'db', state: 'slow' },
      { id: 'm2', t: old[2] + 0.1, type: 'focus', node: 'db' },
      { id: 'm3', t: 9.9, type: 'focus' },
    ],
    diagram: {
      v: 1,
      nodes: [],
      edges: [],
      traffic: [{ route: ['a', 'b'], count: 10, start: old[1], spread: 0, hop: 1 }],
    },
  }
  const lengths = [1, 4, 0.6]
  const p = voiced(scene, lengths)
  const { spans, seconds } = timeline(lengths)
  assert.equal(p.seconds, seconds)
  const t = p.marks.map((m) => m.t)
  assert.ok(
    Math.abs(t[0] - (spans[1].from + 0.2 * ((spans[2].from - spans[1].from) / (old[2] - old[1])))) <
      0.15,
  )
  assert.ok(t[1] >= spans[2].from && t[1] < spans[2].to + 0.3, 'üçüncü cümlenin içinde')
  assert.ok(t[0] < t[1] && t[1] <= t[2] && t[2] <= seconds - 0.1)
  assert.ok(Math.abs(p.diagram.traffic[0].start - spans[1].from) < 0.06)
  // Each sentence's first caption starts on its speech.
  const firsts = spans.map((s) => p.cues.find((c) => Math.abs(c.from - s.from) < 0.05))
  assert.ok(firsts.every(Boolean), JSON.stringify(p.cues))
  const w = warp([2, 5], [3, 4], 10, 8)
  assert.equal(w(0), 0)
  assert.equal(w(2), 3)
  assert.equal(w(10), 8)
  assert.ok(w(3) > 3 && w(3) < 4)
})

test('S47: ses seçimi, dil uyarısı ve yalnız yerel adres', async () => {
  const list = [
    { id: 'p1', name: 'Tahir', language: 'tr', source: 'profile' },
    { id: 'kokoro:af', name: 'Heart', language: 'en', source: 'engine' },
  ]
  assert.equal(pickVoice(list).id, 'p1')
  assert.equal(pickVoice(list, 'tahir').id, 'p1')
  assert.match(pickVoice(list, 'Yok'), /adlı ses yok.*Tahir \(tr\)/)
  assert.match(pickVoice([...list, { id: 'p2', name: 'İkinci', source: 'profile' }]), /--voice/)
  assert.match(pickVoice(list.slice(1)), /profili yok/)
  assert.equal(languageNote(list[0]), null)
  assert.match(languageNote({ name: 'X', language: 'en' }), /Türkçe/)
  await assert.rejects(voices('http://192.168.1.5:17493'), /bu bilgisayar/)
  await assert.rejects(
    voices('http://127.0.0.1:1', () => Promise.reject(new Error('x'))),
    /Voicebox açık değil/,
  )
  let sent
  const fake = async (url, init) => {
    sent = { url, body: JSON.parse(init.body), head: init.headers }
    return new Response(tone(0.2), { status: 200 })
  }
  const bytes = await speak('Merhaba.', 'p1', { fetch: fake, model: 'chatterbox' })
  assert.ok(bytes.length > 44)
  assert.equal(sent.url, 'http://127.0.0.1:17493/v1/audio/speech')
  assert.deepEqual(sent.body, {
    model: 'chatterbox',
    voice: 'p1',
    input: 'Merhaba.',
    response_format: 'wav',
  })
  const bad = async () =>
    new Response(JSON.stringify({ error: { message: "The voice 'x' does not exist." } }), {
      status: 404,
    })
  await assert.rejects(speak('a', 'x', { fetch: bad }), /Ses üretilemedi \(404\): The voice/)
})
