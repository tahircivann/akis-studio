import { createServer } from 'vite'
import { chromium } from 'playwright'
import { existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const server = await createServer({
  server: { host: '127.0.0.1', port: 5167, hmr: false, watch: null },
})
await server.listen()
const browser = await chromium.launchPersistentContext('', {
  headless: true,
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--enable-precise-memory-info'],
})
let peak = 0
function sample() {
  const rows = execFileSync('ps', ['-eo', 'pid=,ppid=,rss='])
    .toString()
    .trim()
    .split('\n')
    .map((l) => l.trim().split(/\s+/).map(Number))
  const children = new Set([process.pid])
  for (let i = 0; i < 6; i++)
    for (const [pid, parent] of rows) if (children.has(parent)) children.add(pid)
  const rss = Math.round(
    rows.filter(([pid]) => pid !== process.pid && children.has(pid)).reduce((acc, r) => acc + r[2], 0) /
      1024,
  )
  peak = Math.max(peak, rss)
  return rss
}
const timer = setInterval(sample, 2000)
try {
  const page = await browser.newPage()
  page.on('console', (m) => {
    if (m.text().startsWith('Progress')) console.log(m.text(), peak)
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('canvas')
  const initial = sample()
  const quota = await page.evaluate(() => navigator.storage.estimate())
  console.log(quota)
  if (quota.quota - quota.usage < 900e6) throw Error('Insufficient test space')
  const stats = await page.evaluate(
    async (seconds) => {
      const { encode } = await import('/src/media.ts')
      const root = await navigator.storage.getDirectory()
      const file = await root.getFileHandle('measurement.mp4', { create: true })
      const ss = Array.from({ length: Math.ceil(seconds / 30) }, (_, i) => ({
        id: String(i),
        title: 'İstek akışı',
        kind: ['flow', 'cache', 'miss', 'hit', 'compare'][i % 5],
        seconds: Math.min(30, seconds - i * 30),
        notes: '',
      }))
      const trial = new AbortController()
      try {
        await encode(ss, 1080, true, trial.signal, () => trial.abort(), false, file)
        throw Error('İptal edilemedi')
      } catch (e) {
        if (e.name !== 'AbortError') throw e
      }
      const started = performance.now()
      let last = -1,
        heap = 0
      const result = await encode(
        ss,
        1080,
        true,
        new AbortController().signal,
        (x) => {
          heap = Math.max(heap, performance.memory.usedJSHeapSize)
          if (Math.floor(x * 20) > last) {
            last = Math.floor(x * 20)
            console.log(
              'Progress ' +
                last * 5 +
                '% after ' +
                Math.round((performance.now() - started) / 1000) +
                's',
            )
          }
        },
        false,
        file,
      )
      const elapsed = (performance.now() - started) / 1000
      const v = document.createElement('video')
      v.src = URL.createObjectURL(result)
      await new Promise((ok, no) => {
        v.onloadedmetadata = ok
        v.onerror = () => no(Error('video format'))
      })
      const data = {
        duration: v.duration,
        width: v.videoWidth,
        height: v.videoHeight,
        bytes: result.size,
        elapsed,
        heap,
        abortRetry: true,
      }
      URL.revokeObjectURL(v.src)
      await root.removeEntry('measurement.mp4')
      return data
    },
    Number(process.argv[2] || 900),
  )
  const report = {
    ...stats,
    initialRSSMiB: initial,
    peakRSSMiB: peak,
    browser: await page.evaluate(() => navigator.userAgent),
  }
  console.log(report)
  mkdirSync('test-output', { recursive: true })
  writeFileSync('test-output/video-' + stats.duration + '.json', JSON.stringify(report))
} finally {
  clearInterval(timer)
  await browser.close()
  await server.close()
}
