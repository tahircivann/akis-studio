import { test } from 'node:test'
import assert from 'node:assert/strict'
import { audit, readingIssues, readNeed, captionRate } from '../src/readability.ts'

const scene = (marks = [], cues, seconds = 10) => ({
  id: 'a',
  kind: 'flow',
  title: 'Tekrar deneme',
  seconds,
  notes: '',
  marks,
  cues,
})
const note = (t, text, node = 'api') => ({ id: 'n' + t, type: 'note', t, node, text })

test('S53: reading time is letters at 15 a second plus 1.5 s', () => {
  assert.equal(readNeed(''), 1.5)
  assert.equal(readNeed('a'.repeat(30)), 3.5)
})

test('S53: a note shown too briefly is reported with its second and both durations', () => {
  const text = 'Zaman aşımı, sunucuda ne olduğunu söylemez'
  const short = readingIssues(scene([note(8, text)]))
  assert.equal(short.length, 1)
  assert.match(short[0], /^Not 8,0 sn'de 2,0 sn kalıyor, okumak 4,3 sn ister/)
  // Lengthening the scene clears it.
  assert.deepEqual(readingIssues(scene([note(8, text)], undefined, 13)), [])
})

test('S53: a note replaced on the same node counts until the replacement only', () => {
  const text = 'Veritabanı işi hâlâ yapıyor'
  assert.equal(readingIssues(scene([note(1, text), note(2, 'Bitti')])).length, 1)
  // Another node's note does not hide it.
  assert.deepEqual(readingIssues(scene([note(1, text), note(2, 'Bitti', 'db')])), [])
  // An empty note clears it as well.
  assert.equal(
    readingIssues(scene([note(1, text), { id: 'x', type: 'note', t: 2, node: 'api', text: '' }]))
      .length,
    1,
  )
})

test('S53: captions faster than 17 letters a second are reported', () => {
  const text = 'a'.repeat(40)
  assert.deepEqual(readingIssues(scene([], [{ from: 0, to: 40 / captionRate, text }])), [])
  const fast = readingIssues(scene([], [{ from: 1, to: 2, text }]))
  assert.equal(fast.length, 1)
  assert.match(fast[0], /^Altyazı 1,0 sn'de saniyede 40 harf \(en çok 17\)/)
  // A caption cut by the scene end counts only its visible part.
  assert.equal(readingIssues(scene([], [{ from: 9, to: 12, text: 'a'.repeat(30) }])).length, 1)
})

test('S53: terminal answers and titles need their reading time too', () => {
  const ask = {
    id: 'q',
    type: 'term',
    t: 9,
    line: 'ask',
    text: 'Devam?',
    reply: 'evet, bütün kayıtları sil',
  }
  assert.match(readingIssues(scene([ask]))[0], /^Terminal yanıtı/)
  assert.match(readingIssues({ ...scene(), title: 'a'.repeat(60), seconds: 4 })[0], /^Başlık 4,0 sn/)
})

test('S53: the audit lists them under Süre; the opening teaser is skipped', () => {
  const s = scene([note(9, 'Bekleme katlanır, rastgele sapma eklenir')])
  assert.ok(audit([s]).some((f) => f.aspect === 'Süre' && /^Not/.test(f.text)))
  assert.deepEqual(readingIssues({ ...s, hook: { from: 0, index: 0, length: 3 } }), [])
})
