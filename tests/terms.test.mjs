import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyTerms, termChanges, mergeRange, cueIssues, context } from '../src/terms.ts'
import { uncoveredGaps, activeTicks } from '../src/coverage.ts'
import { subtitles } from '../src/model.ts'

test('every uncovered stretch with sound is listed in order', () => {
  const pcm = new Float32Array(16000 * 10)
  pcm.fill(0.12, 16000 * 2, 16000 * 3)
  pcm.fill(0.12, 16000 * 6, 16000 * 7)
  const ticks = activeTicks(pcm)
  const gaps = uncoveredGaps(ticks, [{ from: 4, to: 5, text: 'a' }], 10)
  assert.equal(gaps.length, 2)
  assert.ok(gaps[0].at < gaps[1].at)
  assert.deepEqual(uncoveredGaps(ticks, [{ from: 0, to: 10, text: 'tamam' }], 10), [])
})
test('approved terms fix spelling and keep Turkish suffixes and letters', () => {
  const terms = [
    { from: 'redis', to: 'Redis' },
    { from: 'ttl', to: 'TTL' },
    { from: 'http 429', to: 'HTTP 429' },
  ]
  assert.equal(
    applyTerms("redis'e yazıp ttl süresini ayarla", terms),
    "Redis'e yazıp TTL süresini ayarla",
  )
  assert.equal(applyTerms('sunucu http-429 döndü', terms), 'sunucu HTTP 429 döndü')
  // No partial words.
  assert.equal(applyTerms('redisli değil, attl değil', terms), 'redisli değil, attl değil')
  const cues = [
    { from: 0, to: 1, text: 'ığüşöç redis' },
    { from: 1, to: 2, text: 'aynı' },
  ]
  assert.deepEqual(termChanges(cues, terms), [
    { index: 0, before: 'ığüşöç redis', after: 'ığüşöç Redis' },
  ])
})
test('re-transcribing one range keeps the lines around it and the hand edits', () => {
  const cues = [
    { from: 0, to: 2, text: 'Elle düzelttim' },
    { from: 2, to: 4, text: 'eski' },
    { from: 5, to: 7, text: 'Sonraki satır' },
  ]
  const merged = mergeRange(cues, 2, 5, [
    { from: 2, to: 3.2, text: 'Yeni ilk cümle.' },
    { from: 3.2, to: 6, text: 'İkinci cümle.' },
  ])
  assert.deepEqual(merged, [
    { from: 0, to: 2, text: 'Elle düzelttim' },
    { from: 2, to: 3.2, text: 'Yeni ilk cümle.' },
    { from: 3.2, to: 5, text: 'İkinci cümle.' },
    { from: 5, to: 7, text: 'Sonraki satır' },
  ])
  assert.match(
    subtitles([{ seconds: 7, cues: merged }], false),
    /00:00:03,200 --> 00:00:05,000\nİkinci cümle\./,
  )
  assert.match(subtitles([{ seconds: 7, cues: merged }], true), /^WEBVTT/)
})
test('overlapping, zero-length and outside lines are flagged separately', () => {
  assert.deepEqual(
    cueIssues(
      [
        { from: 0, to: 2, text: 'a' },
        { from: 1.5, to: 3, text: 'b' },
        { from: 4, to: 4, text: 'c' },
        { from: 5, to: 11, text: 'd' },
        { from: 6, to: 7, text: ' ' },
      ],
      10,
    ),
    ['', 'overlap', 'zero', 'outside', 'empty'],
  )
  assert.deepEqual(
    context(
      [
        { from: 0, to: 2, text: 'a' },
        { from: 5, to: 7, text: 'b' },
      ],
      2,
      5,
      10,
    ),
    { from: 0, to: 7 },
  )
})
