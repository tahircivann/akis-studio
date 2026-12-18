// S23: render and export a scene with 1000 simultaneous requests at 30 fps.
// Measures the renderer alone (ms per frame, CPU side: the browser may rasterize later) and a
// full MP4 export through encode(), with and without the traffic, which is the number that counts.
// Usage: node scripts/benchmark-traffic.mjs [seconds]
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
const seconds = Number(process.argv[2] || 10)
const server = await createServer({
  server: { host: '127.0.0.1', port: 5169, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log(e.message))
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('canvas')
  const stats = await page.evaluate(async (seconds) => {
    const { makeRenderer } = await import('/src/render.ts')
    const { rush } = await import('/src/diagram.ts')
    const { encode } = await import('/src/media.ts')
    const scene = {
      id: 'rush',
      kind: 'flow',
      title: '1000 istek aynı anda',
      seconds,
      notes: '',
      diagram: rush(),
    }
    const measure = (width, height) => {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const draw = makeRenderer(canvas)
      const frames = seconds * 30
      const times = []
      for (let i = 0; i < frames; i++) {
        const t0 = performance.now()
        draw(scene, 0, i / 30)
        times.push(performance.now() - t0)
      }
      times.sort((a, b) => a - b)
      const mean = times.reduce((a, b) => a + b, 0) / times.length
      return {
        frames,
        meanMs: +mean.toFixed(2),
        p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(2),
        maxMs: +times.at(-1).toFixed(2),
      }
    }
    const landscape = measure(1920, 1080)
    const portrait = measure(1080, 1920)
    // The same scene without traffic, as a reference for the export cost.
    const plain = { ...scene, diagram: { ...scene.diagram, traffic: undefined } }
    let started = performance.now()
    await encode([plain], 1080, true, new AbortController().signal, () => {}, false)
    const plainSeconds = (performance.now() - started) / 1000
    started = performance.now()
    const blob = await encode([scene], 1080, true, new AbortController().signal, () => {}, false)
    const exportSeconds = (performance.now() - started) / 1000
    const v = document.createElement('video')
    v.src = URL.createObjectURL(blob)
    await new Promise((ok, no) => {
      v.onloadedmetadata = ok
      v.onerror = () => no(Error('video format'))
    })
    return {
      requests: 1000,
      renderer1080p: landscape,
      renderer1080x1920: portrait,
      export: {
        seconds: +exportSeconds.toFixed(2),
        msPerFrame: +((exportSeconds * 1000) / (seconds * 30)).toFixed(2),
        withoutTrafficMsPerFrame: +((plainSeconds * 1000) / (seconds * 30)).toFixed(2),
        duration: v.duration,
        width: v.videoWidth,
        height: v.videoHeight,
        bytes: blob.size,
      },
    }
  }, seconds)
  const report = { ...stats, browser: await page.evaluate(() => navigator.userAgent) }
  console.log(JSON.stringify(report, null, 2))
  mkdirSync('test-output', { recursive: true })
  writeFileSync('test-output/traffic-benchmark.json', JSON.stringify(report, null, 2))
} finally {
  await browser.close()
  await server.close()
}
