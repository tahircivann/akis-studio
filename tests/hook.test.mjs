import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { withHook, pickHook, dramaAt, shownIndex, hookSeconds, hookPeak } from '../src/hook.ts'
import { fromYaml, toYaml } from '../src/yaml.ts'
import { makeProject, draft, styled, subtitles } from '../src/model.ts'
import { audit } from '../src/readability.ts'

const episode = () => {
  const r = fromYaml(readFileSync('examples/bolum-01/bolum.yaml', 'utf8'))
  assert.ok(r.ok)
  return r.project
}

test('S48: örnek bölümde açılış hata ve büyük sayının olduğu andan, en çok 3 sn', () => {
  const p = episode()
  assert.equal(p.hook, true)
  const scenes = withHook(p.scenes, p.hook)
  assert.equal(scenes.length, p.scenes.length + 1)
  const [open] = scenes
  assert.ok(open.seconds <= hookSeconds)
  const source = p.scenes[open.hook.index]
  const inside = (source.marks ?? []).filter(
    (m) => m.t >= open.hook.from && m.t <= open.hook.from + open.seconds,
  )
  assert.ok(
    inside.some((m) => m.type === 'state' && m.state === 'fail') ||
      (source.diagram?.traffic?.length ?? 0) > 0,
    'a failure or a crowd',
  )
  // The strongest event shows before the closing question.
  const fail = inside.find((m) => m.type === 'state' && m.state === 'fail')
  if (fail) assert.ok(fail.t - open.hook.from <= hookPeak + 1e-9)
  assert.equal(open.part, undefined)
  assert.equal(open.id, source.id + '-hook')
})

test('S48: açılış kaynak sahnesi kadar okunur, iki formatta da', () => {
  const p = episode()
  const scenes = styled(p, withHook(p.scenes, true))
  const source = scenes[scenes[0].hook.index + 1]
  const own = (list) => list.map((f) => f.aspect + f.text)
  assert.deepEqual(own(audit([scenes[0]])), own(audit([source])))
})

test('S48: hook kapalıyken sahneler aynen kalır', () => {
  const p = episode()
  assert.equal(withHook(p.scenes, false), p.scenes)
  assert.equal(withHook(p.scenes, undefined), p.scenes)
  assert.equal(subtitles(withHook(p.scenes, false), false), subtitles(p.scenes, false))
})

test('S48: sahne numarası verilirse an yalnızca o sahnede aranır; sakin projede açılış yok', () => {
  const p = episode()
  const [open] = withHook(p.scenes, 6)
  assert.equal(open.hook.index, 5)
  const calm = makeProject('Sakin', draft('Sakin', 'Giriş | bir iki üç\nAkış | dört beş'))
  assert.equal(pickHook(calm.scenes), null)
  assert.equal(withHook(calm.scenes, true), calm.scenes)
  // A scene number still gives an opening, from the middle of a quiet scene.
  calm.scenes[1].seconds = 8
  assert.equal(withHook(calm.scenes, 2)[0].hook.from, 4 - hookPeak)
})

test('S48: hata sayaç ve kalabalıktan ağır basar', () => {
  const s = { kind: 'flow', seconds: 10, marks: [] }
  const at = (marks) => dramaAt({ ...s, marks }, 5)
  assert.ok(
    at([{ id: 'a', t: 5, type: 'state', node: 'api', state: 'fail' }]) >
      at([{ id: 'b', t: 5, type: 'count', text: 'İstek', value: 27 }]),
  )
  assert.ok(
    at([{ id: 'b', t: 5, type: 'count', text: 'İstek', value: 1000 }]) >
      at([{ id: 'b', t: 5, type: 'count', text: 'İstek', value: 27 }]),
  )
  assert.equal(at([{ id: 'c', t: 9, type: 'state', node: 'api', state: 'fail' }]), 0)
})

test('S48: açılışın sesi, altyazısı ve numarası kaynaktan; YAML taşır', () => {
  const p = episode()
  const voice = new Blob([new Uint8Array(4)], { type: 'audio/wav' })
  const first = withHook(p.scenes, true)[0].hook
  const i = first.index
  const cue = (from, to, text) => ({ from: first.from + from, to: first.from + to, text })
  p.scenes[i] = {
    ...p.scenes[i],
    voice,
    trim: 0.5,
    cues: [cue(-2, -0.5, 'önce'), cue(0.2, 1.5, 'açılışta'), cue(2.5, 3.5, 'soru altında')],
  }
  const scenes = withHook(p.scenes, true)
  const [open] = scenes
  assert.equal(open.voice, voice)
  assert.equal(open.trim, 0.5 + open.hook.from)
  assert.deepEqual(
    open.cues.map((c) => [c.from, c.to, c.text]),
    [[0.2, 1.5, 'açılışta']],
  )
  assert.equal(shownIndex(scenes, 0), i)
  assert.equal(shownIndex(scenes, 1), 0)
  assert.equal(shownIndex(scenes, scenes.length - 1), p.scenes.length - 1)
  const q = makeProject('Kanca', draft('Kanca', 'Giriş | bir iki üç'))
  assert.doesNotMatch(toYaml(q).text, /^hook:/m)
  for (const v of [true, 3]) {
    q.hook = v
    const back = fromYaml(toYaml(q).text)
    assert.ok(back.ok)
    assert.equal(back.project.hook, v)
  }
  q.hook = false
  assert.equal(fromYaml(toYaml(q).text).project.hook, undefined)
})
