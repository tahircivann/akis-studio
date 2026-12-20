import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  sfxCues,
  sfxSound,
  sfxGain,
  mixSfx,
  sfxPeak,
  sfxLength,
  sfxKinds,
  duckRatio,
} from '../src/sfx.ts'
import { toYaml, fromYaml } from '../src/yaml.ts'
import { makeProject, draft, styled } from '../src/model.ts'
import { rush } from '../src/diagram.ts'

const rate = 48000
const db = (a, b) => 20 * Math.log10(a / b)
const peakOf = (pcm, a = 0, b = pcm.length) => {
  let p = 0
  for (let i = a; i < b; i++) p = Math.max(p, Math.abs(pcm[i]))
  return p
}
const firstSound = (pcm, from = 0) => {
  for (let i = from; i < pcm.length; i++) if (Math.abs(pcm[i]) > 1e-6) return i
  return -1
}
const scene = (marks, extra = {}) => ({ kind: 'flow', seconds: 10, marks, ...extra })

test('S49: olaylar ses efektine dönüşür; sahne dışı ve üst üste binenler düşer', () => {
  const cues = sfxCues(
    scene([
      { id: 'a', t: 1, type: 'send', from: 'client', to: 'api' },
      { id: 'b', t: 1.03, type: 'send', from: 'client', to: 'api' },
      { id: 'c', t: 2, type: 'state', node: 'api', state: 'fail' },
      { id: 'd', t: 3, type: 'state', node: 'api', state: 'ok' },
      { id: 'e', t: 3.5, type: 'state', node: 'api', state: 'none' },
      { id: 'f', t: 4, type: 'count', text: 'İstek', value: 3 },
      { id: 'g', t: 5, type: 'camera', node: 'api' },
      { id: 'h', t: 6, type: 'note', node: 'api', text: 'not' },
      { id: 'i', t: 7, type: 'focus', node: 'api' },
      { id: 'j', t: 12, type: 'send', from: 'client', to: 'api' },
    ]),
  )
  assert.deepEqual(
    cues.map((c) => [c.t, c.kind]),
    [
      [1, 'whoosh'],
      [2, 'fail'],
      [3, 'ok'],
      [4, 'tick'],
      [5, 'camera'],
      [6, 'pop'],
    ],
  )
})

test('S49: terminal komutu tuş sesleriyle yazılır, çıkış kodu sonucu söyler', () => {
  const cues = sfxCues(
    scene([
      { id: 'a', t: 1, type: 'term', line: 'cmd', text: 'temizle --kuru' },
      { id: 'b', t: 3, type: 'term', line: 'exit', value: 0 },
      { id: 'c', t: 4, type: 'term', line: 'cmd', text: 'gizli', typed: false },
      { id: 'd', t: 5, type: 'term', line: 'exit', value: 1 },
    ]),
  )
  const keys = cues.filter((c) => c.kind === 'key')
  assert.equal(keys.length, 'temizle --kuru'.length)
  assert.ok(keys.at(-1).t < 1 + 1.2)
  assert.deepEqual(
    cues.filter((c) => c.kind !== 'key').map((c) => [c.t, c.kind]),
    [
      [3, 'ok'],
      [5, 'fail'],
    ],
  )
})

test('S49: kalabalıkta başarısız istekler seyrek bir tıkla duyulur', () => {
  const d = rush()
  const cues = sfxCues({ kind: 'flow', seconds: 30, diagram: d, marks: [] })
  const taps = cues.filter((c) => c.kind === 'tap')
  assert.ok(taps.length > 3, 'hata tıkları var')
  for (let i = 1; i < taps.length; i++) assert.ok(taps[i].t - taps[i - 1].t >= 0.15 - 1e-9)
  assert.ok(taps.length / 30 <= 7)
  assert.deepEqual(cues, sfxCues({ kind: 'flow', seconds: 30, diagram: d, marks: [] }))
})

test('S49: her ses kodla üretilir, tepe 1, sessiz biter', () => {
  for (const k of sfxKinds) {
    const s = sfxSound(k, rate)
    assert.equal(s.length, Math.round(sfxLength[k] * rate))
    assert.ok(s.every(Number.isFinite), k)
    assert.ok(Math.abs(peakOf(s) - 1) < 1e-6, k)
    assert.ok(Math.abs(s.at(-1)) < 1e-3, k + ' tıkla bitmiyor')
  }
})

test('S49: efekt olayın karesine oturur, parça sınırları sonucu değiştirmez', () => {
  const cues = [
    { t: 1, kind: 'fail' },
    { t: 2.49, kind: 'tick' },
  ]
  const whole = mixSfx(new Float32Array(rate * 4), 0, rate, cues, 1)
  assert.equal(firstSound(whole), rate * 1)
  assert.ok(Math.abs(firstSound(whole, rate * 1.5) - 2.49 * rate) <= 1, 'bir örnekten az sapma')
  // Export mixes in chunks; two halves give the same samples.
  const a = mixSfx(new Float32Array(rate * 2.5), 0, rate, cues, 1)
  const b = mixSfx(new Float32Array(rate * 1.5), 2.5, rate, cues, 1)
  const joined = new Float32Array(rate * 4)
  joined.set(a)
  joined.set(b, a.length)
  assert.deepEqual(joined, whole)
  assert.ok(Math.abs(peakOf(whole) - sfxPeak * 0.9) < 1e-6)
})

test('S49: anlatım sırasında efekt sesin en az 12 dB altında; düzey 0 iken sessiz', () => {
  const voice = new Float32Array(rate * 4)
  for (let i = 0; i < rate * 2; i++) voice[i] = 0.5 * Math.sin((2 * Math.PI * 200 * i) / rate)
  const track = { pcm: voice, rate, from: 0, gain: 1 }
  const fx = mixSfx(
    new Float32Array(rate * 4),
    0,
    rate,
    [
      { t: 1, kind: 'fail' },
      { t: 3, kind: 'fail' },
    ],
    1,
    track,
  )
  const under = peakOf(fx, rate * 1, rate * 1.5)
  assert.ok(db(under, peakOf(voice, rate * 0.9, rate * 1.5)) <= -12 + 1e-9)
  assert.ok(
    Math.abs(peakOf(fx, rate * 3, rate * 3.5) - sfxPeak * 0.9) < 1e-6,
    'sessizlikte kendi düzeyi',
  )
  // Trim and gain of the recording count.
  assert.equal(sfxGain({ t: 1, kind: 'fail' }, 1, { ...track, from: rate * 2 }), sfxPeak * 0.9)
  assert.ok(sfxGain({ t: 1, kind: 'fail' }, 1, { ...track, gain: 0.5 }) <= duckRatio * 0.25 + 1e-9)
  const off = mixSfx(new Float32Array(rate), 0, rate, [{ t: 0.1, kind: 'ok' }], 0)
  assert.equal(peakOf(off), 0)
})

test('S49: YAML sfx: true ya da düzey taşır; yoksa kapalı', () => {
  const p = makeProject('Efekt', draft('Efekt', 'Giriş | bir iki üç'))
  const off = fromYaml(toYaml(p).text)
  assert.ok(off.ok)
  assert.equal(off.project.sfx, undefined)
  assert.equal(styled(off.project, off.project.scenes)[0].fx, undefined)
  p.sfx = 1
  const { text } = toYaml(p)
  assert.match(text, /^sfx: true$/m)
  const on = fromYaml(text)
  assert.ok(on.ok)
  assert.equal(on.project.sfx, 1)
  assert.equal(styled(on.project, on.project.scenes)[0].fx, 1)
  p.sfx = 0.4
  assert.equal(fromYaml(toYaml(p).text).project.sfx, 0.4)
  const bad = fromYaml(toYaml(p).text.replace('sfx: 0.4', 'sfx: 3'))
  assert.equal(bad.ok, false)
})
