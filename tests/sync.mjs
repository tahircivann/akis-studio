// End-to-end timing probe. Inject two synthetic clicks into a real MediaRecorder,
// split, swap the middle sections, then detect caption pixels and sound independently.
import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('test-output', { recursive: true })
const duration = Number(process.env.SYNC_DURATION || 300)
const server = spawn(process.execPath, ['start.mjs'], { env: { ...process.env, PORT: '4389' } })
await once(server.stdout, 'data')
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--autoplay-policy=no-user-gesture-required'],
})
const page = await browser.newPage()
const click = (name) => page.getByRole('button', { name, exact: true }).click()
const title = (name) => page.getByTitle(name, { exact: true }).click()
const seek = (value) =>
  page.locator('.seek').evaluate((e, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v)
    e.dispatchEvent(new Event('input', { bubbles: true }))
  }, String(value))
const half = duration / 2
try {
  console.log('Chromium', browser.version(), duration, 's')
  page.on('pageerror', (err) => console.error(err))
  await page.addInitScript((half) => {
    const Native = AudioContext
    let mic
    navigator.mediaDevices.getUserMedia = async () => {
      mic = new Native({ sampleRate: 48000 })
      await mic.resume()
      const dest = mic.createMediaStreamDestination()
      window.inject = () => {
        // A quiet bed keeps Opus active through the entire recording.
        const bed = mic.createOscillator(),
          quiet = mic.createGain()
        quiet.gain.value = 0.01
        bed.connect(quiet).connect(dest)
        bed.start()
        const epoch = mic.currentTime
        window.progress = () => mic.currentTime - epoch
        for (const offset of [1, half * 2 - 1]) {
          const osc = mic.createOscillator()
          osc.frequency.value = 880
          osc.connect(dest)
          const t = epoch + offset
          osc.start(t)
          osc.stop(t + 0.07)
        }
      }
      return dest.stream
    }
    const recorder = MediaRecorder.prototype
    const { start, pause, resume } = recorder
    recorder.start = function (...args) {
      start.apply(this, args)
      window.inject()
    }
    recorder.pause = function () {
      pause.call(this)
      mic.suspend()
    }
    recorder.resume = function () {
      resume.call(this)
      mic.resume()
    }
    window.AudioContext = class extends Native {
      constructor(...args) {
        super(...args)
        window.output = this
      }
      createGain() {
        const gain = super.createGain()
        this.probe ??= this.createAnalyser()
        gain.connect(this.probe)
        return gain
      }
    }
  }, half)
  await page.goto('http://127.0.0.1:4389/')
  await click('Boş proje')
  await click('Ayarları aç')
  await page.locator('.tools select').selectOption('text')
  await click('Ses kaydet')
  await page.waitForSelector('.stop')
  await page.waitForTimeout(2000)
  await title('Kaydı duraklat')
  await page.waitForTimeout(1100)
  await title('Kayda devam et')
  await page.waitForFunction((d) => window.progress() >= d, duration, { timeout: duration * 2500 })
  await page.locator('.stop').click()
  await page.waitForSelector('.audio')
  console.log('Recorded', await page.locator('.stepper input').inputValue())
  await page.locator('.stepper input').fill(String(duration))
  await page.keyboard.press('Enter')
  await title('Altyazılar')
  for (const [i, t] of [1, duration - 1].entries()) {
    await click('Satır ekle')
    await page.getByLabel('Bitiş ' + (i + 1)).fill(String(t + 0.3))
    await page.getByLabel('Başlangıç ' + (i + 1)).fill(String(t))
    await page.locator('dialog textarea').nth(i).fill('İŞARET')
  }
  await click('Uygula')
  for (const point of [2, half, duration - 2]) {
    await seek(point)
    await title('Oynatma konumundan böl (0,1 sn)')
  }
  await page.locator('.clip').nth(2).click()
  await title('Sola taşı')
  const results = []
  for (const t of [1, duration - 1]) {
    await seek(t - 0.7)
    await title('Oynat')
    const pair = await page.evaluate(async () => {
      const ctx = window.output
      const canvas = document
        .querySelector('.screen canvas')
        .getContext('2d', { willReadFrequently: true })
      const pcm = new Float32Array(2048)
      const times = {}
      while (ctx.currentTime < 1.6) {
        await new Promise(requestAnimationFrame)
        ctx.probe?.getFloatTimeDomainData(pcm)
        if (!times.audio && pcm.some((v) => Math.abs(v) > 0.2)) times.audio = ctx.currentTime
        const pixels = canvas.getImageData(740, 846, 120, 34).data
        if (!times.video && pixels.some((v, i) => i % 4 === 0 && v > 200)) times.video = ctx.currentTime
        if (times.audio && times.video) break
      }
      return times
    })
    await title('Duraklat')
    const ms = Math.round(1000 * (pair.audio - pair.video))
    results.push(ms)
    console.log('Preview', t, pair, ms, 'ms')
  }
  await click('Dışa aktar')
  await page
    .getByText(/Başlıkları ve varsa/)
    .locator('input')
    .check()
  await page.getByLabel('Çözünürlük', { exact: true }).last().selectOption('720')
  // Long videos default to using a native file chooser. Use in-memory
  // encoding so the automated test can inspect the resulting download.
  const direct = page.locator('.storageMode[aria-pressed=true]')
  if (await direct.count()) await direct.click()
  await click('Videoyu oluştur')
  await page.locator('dialog progress, dialog video, dialog .warn').first().waitFor()
  console.log('Encoding MP4')
  await page.getByText('Videoyu indir').waitFor({ timeout: 600000 })
  const download = page.waitForEvent('download')
  await page.getByText('Videoyu indir').click()
  const file = 'test-output/sync-' + duration + '.mp4'
  await (await download).saveAs(file)
  const decode = (t, args) =>
    execFileSync(
      'ffmpeg',
      ['-v', 'error', '-ss', String(t - 0.5), '-i', file, '-t', '1', ...args, '-'],
      { maxBuffer: 5e6 },
    )
  for (const t of [1, duration - 1]) {
    const raw = decode(t, ['-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le'])
    const audio =
      new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4).findIndex(
        (v) => Math.abs(v) > 0.2,
      ) / 48000
    const video = decode(t, ['-an', '-vf', 'crop=100:32:590:674,format=gray', '-f', 'rawvideo'])
    const first = video.findIndex((v) => v > 200)
    assert.ok(first >= 0 && audio >= 0)
    const visual = Math.floor(first / (100 * 32)) / 30
    const ms = Math.round(1000 * (audio - visual))
    console.log('MP4', t, { audio, visual }, ms, 'ms')
    results.push(ms)
  }
  assert.ok(
    results.every((n) => Math.abs(n) <= 100),
    JSON.stringify(results),
  )
} finally {
  await browser.close()
  server.kill()
}
