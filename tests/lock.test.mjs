import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planned, lockToSpeech, basisOf, voiced } from '../src/voice.ts'
import { alignText, cuesFromText } from '../src/script.ts'
import { splitScene, makeProject, draft } from '../src/model.ts'
import { toYaml, fromYaml } from '../src/yaml.ts'

const text =
  'Servis yavaşlar ve istekler birikir. Herkes aynı anda tekrar dener ve yük katlanır. Rastgele bekleme bu dalgayı dağıtır.'
// The draft placed the animations for an even reading pace over 12 s.
function scene(extra = {}) {
  const at = planned(text, 12)
  return {
    id: 'a',
    title: 'Tekrar',
    kind: 'flow',
    notes: text,
    seconds: 12,
    marks: [
      { id: 'm1', t: Math.round(at[0] * 10) / 10, type: 'state', node: 'api', state: 'slow' },
      { id: 'm2', t: Math.round(at[1] * 10) / 10, type: 'count', text: 'İstek', value: 27 },
      { id: 'm3', t: Math.round((at[1] + 1) * 10) / 10, type: 'state', node: 'api', state: 'fail' },
      { id: 'm4', t: Math.round(at[2] * 10) / 10, type: 'state', node: 'api', state: 'ok' },
    ],
    diagram: {
      v: 1,
      nodes: [],
      edges: [],
      traffic: [
        { route: ['a', 'b'], count: 10, start: Math.round(at[1] * 10) / 10, spread: 1, hop: 0.5 },
      ],
    },
    ...extra,
  }
}
// Speech as recorded: the speaker pauses before the second and third sentences, later than planned.
const spans = [
  { from: 0.8, to: 3.4 },
  { from: 5.6, to: 9.2 },
  { from: 11.5, to: 14.1 },
]

test('S45: cümle başlangıçları kayıttaki duraklardan bulunur', () => {
  const { starts, cues } = alignText(text, 15, spans)
  assert.deepEqual(starts, [0.8, 5.6, 11.5])
  assert.deepEqual(cues, cuesFromText(text, 15, spans))
})

test('S45: her hareket kendi cümlesiyle kayar; sıra korunur, sahne dışına düşmez', () => {
  const s = scene()
  const before = planned(text, 12)
  const { starts } = alignText(text, 15, spans)
  const moved = lockToSpeech(s, starts, 15)
  const t = Object.fromEntries(moved.marks.map((m) => [m.id, m.t]))
  // A mark at a sentence start lands on that sentence in the recording.
  assert.ok(Math.abs(t.m1 - 0.8) <= 0.3, 'm1 ' + t.m1)
  assert.ok(Math.abs(t.m2 - 5.6) <= 0.3, 'm2 ' + t.m2)
  assert.ok(Math.abs(t.m4 - 11.5) <= 0.3, 'm4 ' + t.m4)
  // Inside a sentence it keeps its share of the way to the next one.
  const share = 1 / (before[2] - before[1])
  assert.ok(Math.abs(t.m3 - (5.6 + share * (11.5 - 5.6))) <= 0.3, 'm3 ' + t.m3)
  assert.deepEqual(
    moved.marks.map((m) => m.id),
    ['m1', 'm2', 'm3', 'm4'],
  )
  assert.ok(moved.marks.every((m) => m.t >= 0 && m.t < 15))
  assert.ok(Math.abs(moved.diagram.traffic[0].start - 5.6) <= 0.3)
  assert.deepEqual(moved.said, [0.8, 5.6, 11.5])
})

test('S45: yeniden kayıt saklanan başlangıçlardan kaydırır; aynı kayıt hiçbir şeyi oynatmaz', () => {
  const first = { ...scene(), ...lockToSpeech(scene(), [0.8, 5.6, 11.5], 15), seconds: 15 }
  const same = lockToSpeech(first, [0.8, 5.6, 11.5], 15)
  assert.deepEqual(same.marks, first.marks)
  // A faster second take: every sentence 2 s earlier from the second on.
  const again = lockToSpeech(first, [0.8, 3.6, 9.5], 13)
  const t = Object.fromEntries(again.marks.map((m) => [m.id, m.t]))
  assert.ok(Math.abs(t.m2 - 3.6) <= 0.3)
  assert.ok(Math.abs(t.m4 - 9.5) <= 0.3)
  assert.deepEqual(again.said, [0.8, 3.6, 9.5])
})

test('S45: metin cümle sayısı tutmazsa hareketler yerinde kalır', () => {
  const s = scene({ said: [0.5, 4] })
  assert.equal(basisOf(s), null)
  const moved = lockToSpeech(s, [0.8, 5.6, 11.5], 15)
  assert.equal(moved.marks, undefined)
  assert.deepEqual(moved.said, [0.8, 5.6, 11.5])
  assert.deepEqual(lockToSpeech(scene(), [], 15), { said: undefined })
})

test('S45: Voicebox sesi başlangıçları saklar; bölünen sahne onları bırakır; YAML taşır', () => {
  const v = voiced(scene(), [2, 3, 2])
  assert.deepEqual(v.said, [0.3, 2.75, 6.2])
  const p = makeProject('Kilit', draft('Kilit', 'Giriş | bir iki üç'))
  Object.assign(p.scenes[0], { notes: text, said: [0.8, 5.6, 11.5], seconds: 15 })
  const back = fromYaml(toYaml(p).text)
  assert.ok(back.ok)
  assert.deepEqual(back.project.scenes[0].said, [0.8, 5.6, 11.5])
  assert.match(toYaml(p).text, /said: \[ 0\.8, 5\.6, 11\.5 \]/)
  const halves = splitScene(back.project.scenes, 0, 6)
  assert.equal(halves[0].said, undefined)
  assert.equal(halves[1].said, undefined)
})
