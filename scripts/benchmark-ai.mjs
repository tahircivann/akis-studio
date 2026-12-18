import { briefPrompt, prompt, requestDraft, qualityWarning } from '../src/generate.ts'
import { mkdirSync, writeFileSync } from 'node:fs'
const model = process.argv[2] || 'qwen3:0.6b'
const topics = [
  'Redis cache-aside',
  'API idempotency',
  'SQL indeksleri',
  'Eventual consistency',
  'Rate limiting',
  'Retry ve backoff',
  'Circuit breaker',
  'Yük dengeleme',
  'Mesaj kuyrukları',
  'Optimistic locking',
]
const brief = process.argv.includes('--brief')
const prefix = brief ? 'brief' : 'ai'
const rows = []
mkdirSync('test-output', { recursive: true })
for (const topic of topics) {
  const r = { topic, model, valid: false }
  try {
    const story = await requestDraft(
      (brief ? briefPrompt : prompt)(topic, 'Bir örnek, bir hata durumu ve bir çözüm ver.'),
      '',
      model,
      brief ? 420 : 850,
      AbortSignal.timeout(300000),
      (m) => Object.assign(r, m),
      brief ? topic : undefined,
    )
    r.acceptable = !qualityWarning(story)
    r.scenes = story.scenes.length
    r.cards = story.cards.length
    writeFileSync('test-output/' + prefix + '-draft-' + rows.length + '.json', JSON.stringify(story))
  } catch (e) {
    r.error = e.message
  }
  console.log(JSON.stringify(r))
  rows.push(r)
  writeFileSync('test-output/' + prefix + '.json', JSON.stringify(rows, null, 2))
  if (r.error && !r.ms) process.exit(1)
}
