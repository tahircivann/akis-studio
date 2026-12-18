import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  planFromQuestion,
  planScenes,
  swapOpening,
  estimate,
  measuredWpm,
  applyDraft,
  planSchema,
  speakSeconds,
} from '../src/plan.ts'
import { checkProject, makeProject } from '../src/model.ts'

test('a question becomes five editable cards and two openings without a model', () => {
  const plan = planSchema.parse(planFromQuestion('Bir kez tıkladım, neden iki sipariş oluştu?', ''))
  assert.deepEqual(
    plan.cards.map((c) => c.role),
    ['observe', 'cause', 'example', 'cost', 'decision'],
  )
  for (const c of plan.cards) assert.ok(c.title && c.note && c.visual && c.seconds > 0)
  assert.equal(plan.openings.length, 2)
  assert.notEqual(plan.openings[0].hook, plan.openings[1].hook)
  const generic = planSchema.parse(
    planFromQuestion('Önbellek neden eski fiyatı döndürdü?', 'Yeni başlayanlar'),
  )
  assert.equal(generic.audience, 'Yeni başlayanlar')
})
test('swapping the opening keeps the body scenes untouched', () => {
  const plan = planFromQuestion('Bir kez tıkladım, neden iki sipariş oluştu?')
  const scenes = planScenes(plan)
  scenes[2].voice = new Blob(['ses'])
  const next = swapOpening(scenes, plan, 1)
  assert.equal(next.length, scenes.length)
  assert.equal(next[0].part, 'opening')
  assert.equal(next[0].title, plan.openings[1].cover)
  assert.notEqual(next[0].id, scenes[0].id)
  for (let i = 1; i < scenes.length; i++) assert.equal(next[i], scenes[i])
})
test('a long plan points at the scenes that take more than their share', () => {
  const plan = planFromQuestion('Soru?')
  assert.equal(estimate(plan).long.length, 0)
  plan.cards[2].seconds = 400
  const est = estimate(plan)
  assert.ok(est.total > 300)
  assert.equal(est.long[0].title, plan.cards[2].title)
  plan.cards[2].seconds = 1
  plan.cards[2].note = Array(1000).fill('söz').join(' ')
  assert.ok(estimate(plan).long.some((s) => s.title === plan.cards[2].title))
})
test('speaking rate comes from recorded scenes, otherwise stays editable', () => {
  assert.equal(measuredWpm([{ notes: 'bir iki üç dört beş altı yedi sekiz', seconds: 30 }]), null)
  const rec = { voice: new Blob(['x']), notes: Array(60).fill('söz').join(' '), seconds: 30 }
  assert.equal(measuredWpm([rec]), 120)
  assert.equal(speakSeconds(Array(130).fill('a').join(' '), 130), 60)
})
test('a model draft never overwrites cards edited by hand', () => {
  const plan = planFromQuestion('Soru?')
  plan.cards[1] = { ...plan.cards[1], note: 'Elle yazdım', edited: true }
  const next = applyDraft(plan, {
    observe: 'Model gözlem',
    cause: 'Model neden',
    example: 'Model örnek',
    cost: 'Model bedel',
    decision: 'Model karar',
  })
  assert.equal(next.cards[0].note, 'Model gözlem')
  assert.equal(next.cards[1].note, 'Elle yazdım')
})
test('plan text goes through the privacy check, public sources only through blocked names', () => {
  const p = makeProject('Video', {
    scenes: [{ kind: 'text', title: 'A', notes: '', seconds: 3 }],
    cards: [],
  })
  p.plan = planFromQuestion('Bir kez tıkladım, neden iki sipariş oluştu?')
  assert.equal(checkProject(p, ''), '')
  p.plan.cards[0].source = 'https://ornekfirma.dev/belge'
  assert.ok(checkProject(p, 'ornekfirma'))
  p.plan.cards[0].source = ''
  p.plan.openings[1].hook = 'Bağlantı: https://ic.example/x'
  assert.ok(checkProject(p, ''))
})
