import { chromium } from 'playwright'
import { parse as parseYaml } from 'yaml'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'

const dir = 'test-output/'
mkdirSync(dir, { recursive: true })
const fixture = dir + 'demo-input.mp4'
const font = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
const lines = [
  'drawbox=x=830:y=0:w=450:h=190:color=magenta:t=fill',
  `drawtext=fontfile=${font}:text='POST /orders':x=70:y=300:fontsize=62:fontcolor=white`,
  `drawtext=fontfile=${font}:text='201 Created':x=700:y=300:fontsize=62:fontcolor=white`,
  `drawtext=fontfile=${font}:text='order ID 42':x=700:y=380:fontsize=48:fontcolor=cyan`,
]
execFileSync('ffmpeg', [
  '-v',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'color=0x203550:s=1280x720:r=15:d=20',
  '-f',
  'lavfi',
  '-i',
  'sine=frequency=660:duration=20',
  '-vf',
  lines.join(','),
  '-threads',
  '2',
  '-c:v',
  'libx264',
  '-preset',
  'ultrafast',
  '-c:a',
  'aac',
  '-shortest',
  fixture,
])

const server = spawn(process.execPath, ['start.mjs'], { env: { ...process.env, PORT: '4391' } })
await once(server.stdout, 'data')
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const url = 'http://127.0.0.1:4391/'
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
const errors = []
page.on('pageerror', (error) => errors.push(String(error)))
page.setDefaultTimeout(20000)
const button = (name) => page.getByRole('button', { name, exact: true })
const click = (name) => button(name).click()
const demoTool = () => page.getByTitle('Ekran demosu', { exact: true }).click()
const saved = () => page.getByText('Kaydedildi', { exact: true }).waitFor()
const approved = () =>
  page
    .getByText(/Görüntüyü izledim/)
    .locator('input')
    .check()
const exportConsent = () =>
  page
    .getByText(/Başlıkları ve varsa/)
    .locator('input')
    .check()
const videoFile = async (name, path) => {
  const pending = page.waitForEvent('download')
  await click(name)
  await (await pending).saveAs(path)
}
function streams(path) {
  return JSON.parse(
    execFileSync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_type,width,height,duration',
      '-of',
      'json',
      path,
    ]),
  ).streams
}
function rgb(path, x, y) {
  return [
    ...execFileSync('ffmpeg', [
      '-v',
      'error',
      '-i',
      path,
      '-vf',
      `format=rgb24,crop=1:1:${x}:${y}`,
      '-frames:v',
      '1',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-',
    ]),
  ]
}
try {
  await page.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = async (options) => {
      if (options.audio !== false) throw Error('Display audio requested')
      if (!window.allowShare) throw new DOMException('Denied', 'NotAllowedError')
      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 360
      const ctx = canvas.getContext('2d')
      const draw = () => {
        ctx.fillStyle = '#203550'
        ctx.fillRect(0, 0, 640, 360)
        ctx.fillStyle = '#ff00ff'
        ctx.fillRect(420, 0, 220, 90)
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(Date.now() % 300, 220, 80, 40)
      }
      draw()
      const stream = canvas.captureStream(25)
      window.displayTrack = stream.getVideoTracks()[0]
      const timer = setInterval(() => {
        if (window.displayTrack.readyState === 'ended') clearInterval(timer)
        else draw()
      }, 40)
      return stream
    }
  })
  await page.goto(url)
  await saved()
  await click('Boş proje')
  await saved()
  await demoTool()
  await click('Ekran seç')
  await page.getByText(/Ekran paylaşımı iptal edildi/).waitFor()
  await page.evaluate(() => (window.allowShare = true))
  await click('Ekran seç')
  await click('Sağ üstü gizle')
  await click('Ekran kaydını başlat')
  await page.waitForTimeout(1400)
  await page.evaluate(() => window.displayTrack.dispatchEvent(new Event('ended')))
  await page
    .getByText(/Görüntüyü izledim/)
    .or(page.locator('dialog [role=alert]'))
    .first()
    .waitFor()
  assert.equal(
    await page
      .locator('dialog [role=alert]')
      .allTextContents()
      .then((x) => x.join(' ')),
    '',
  )
  assert.equal(await page.evaluate(() => window.displayTrack.readyState), 'ended')
  await approved()
  await click('Araya ekle')
  await saved()
  assert.equal(await page.locator('.clip').count(), 2)
  const recorded = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('akis-studio')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    const projects = await new Promise((resolve, reject) => {
      const req = db.transaction('projects').objectStore('projects').getAll()
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    db.close()
    const blob = projects.flatMap((p) => p.scenes).find((s) => s.demo).demo.video
    return Array.from(new Uint8Array(await blob.arrayBuffer()))
  })
  writeFileSync(dir + 'demo-capture.webm', Buffer.from(recorded))
  assert.equal(streams(dir + 'demo-capture.webm').length, 1)
  assert.ok(rgb(dir + 'demo-capture.webm', 550, 45).every((channel) => channel < 35))
  await page.getByTitle('Geri al', { exact: true }).click()
  assert.equal(await page.locator('.clip').count(), 1)
  await saved()
  console.log('Permission cancellation, silent capture, cleanup and undo passed')

  await page.evaluate(() => (navigator.mediaDevices.getDisplayMedia = undefined))
  await demoTool()
  assert.equal(await button('Ekran seç').count(), 0)
  await page.locator('dialog input[type=file]').setInputFiles(fixture)
  await click('Sağ üstü gizle')
  await click('Videoyu hazırla')
  await page.getByText(/Görüntüyü izledim/).waitFor({ timeout: 90000 })
  assert.ok(await button('Araya ekle').isDisabled())
  await page.getByText('Yumuşak kamera hareketi', { exact: true }).locator('input').check()
  await click('Başlangıç odağı')
  await page.locator('.demoFocus .demoMask').click({ position: { x: 80, y: 105 } })
  await click('Bitiş odağı')
  await page.locator('.demoFocus .demoMask').click({ position: { x: 225, y: 105 } })
  await page.getByLabel('Başlangıç (sn)').fill('3')
  await page.getByLabel('Bitiş (sn)').fill('17')
  await page.getByLabel(/Yakınlaştırma/).fill('2.3')
  await page.screenshot({ path: dir + 'demo-dialog.png' })
  await approved()
  await click('Araya ekle')
  await saved()
  await page.reload()
  await page.locator('.clip').last().click()
  await page.getByTitle('Shorts önizlemesi').click()
  async function phoneFrame(name) {
    await page.waitForFunction(() => {
      const canvas = document.querySelector('.screen canvas')
      return canvas.getContext('2d').getImageData(450, 490, 1, 1).data[2] > 50
    })
    await page.locator('.screen').screenshot({ path: dir + 'demo-phone-' + name + '.png' })
  }
  await phoneFrame('request')
  await page.locator('.seek').evaluate((slider) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(slider, '30.5')
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  })
  // Wait for the preview decoder to deliver the new frame.
  await page.waitForFunction(() => {
    const canvas = document.querySelector('.screen canvas'),
      ctx = canvas.getContext('2d')
    const data = ctx.getImageData(40, 350, 820, 460).data
    for (let i = 0; i < data.length; i += 4)
      if (data[i] < 60 && data[i + 1] > 175 && data[i + 2] > 175) return true
    return false
  })
  await phoneFrame('response')
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await page.getByTitle('Yatay önizleme').click()
  await click('Projelerim')
  const download = page.waitForEvent('download')
  await page.getByTitle('Yedek indir').first().click()
  const backup = dir + 'demo-project.akis'
  await (await download).saveAs(backup)
  const files = unzipSync(readFileSync(backup))
  // Backups hold the project as YAML, with each recording under the name it uses.
  const stored = parseYaml(strFromU8(files['project.yaml'])).scenes[1]
  assert.equal(stored.demo.camera.start, 3)
  assert.equal(stored.demo.camera.end, 17)
  assert.equal(stored.demo.camera.zoom, 2.3)
  assert.ok(stored.demo.camera.to.x - stored.demo.camera.from.x > 0.3)
  assert.equal(stored.demo.video, 'demo-02.webm')
  assert.ok(!Object.keys(files).some((f) => f === 'project.json' || /\.demo$/.test(f)))
  writeFileSync(dir + 'demo-sanitized.webm', files['demo-02.webm'])
  const masked = rgb(dir + 'demo-sanitized.webm', 1130, 55)
  assert.ok(
    masked.every((channel) => channel < 35),
    masked,
  )
  assert.equal(streams(dir + 'demo-sanitized.webm').length, 1)
  await page.locator('input[type=file]').setInputFiles(backup)
  await page.locator('.clip').last().click()
  await page.getByTitle('Altyazılar', { exact: true }).click()
  await click('Satır ekle')
  await page.locator('dialog textarea').fill('İstek ve yanıt')
  await click('Uygula')
  await saved()
  await click('Dışa aktar')
  await page.getByLabel('Çözünürlük', { exact: true }).last().selectOption('720')
  await exportConsent()
  await click('Videoyu oluştur')
  const ready = page.getByText('Videoyu indir', { exact: true })
  await ready.waitFor({ timeout: 150000 })
  const render = page.waitForEvent('download')
  await ready.click()
  const mp4 = dir + 'demo-export.mp4'
  await (await render).saveAs(mp4)
  assert.deepEqual(
    streams(mp4).map((s) => [s.codec_type, s.width, s.height, Number(s.duration)]),
    [['video', 1280, 720, 32]],
  )
  const pixels = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-ss',
      '12',
      '-i',
      mp4,
      '-t',
      '20',
      '-vf',
      'fps=1,scale=160:90',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-',
    ],
    { maxBuffer: 2e6 },
  )
  for (let i = 0; i < pixels.length; i += 3)
    assert.ok(
      !(pixels[i] > 170 && pixels[i + 1] < 65 && pixels[i + 2] > 170),
      'Unmasked source color in export',
    )
  for (const [name, time] of [
    ['request', 12.3],
    ['response', 30.5],
  ]) {
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-ss',
      String(time),
      '-i',
      mp4,
      '-frames:v',
      '1',
      dir + 'demo-' + name + '.png',
    ])
  }
  assert.deepEqual(errors, [])
  console.log('Masked 20-second import, camera, reload, backup and 720p MP4 passed')
} catch (error) {
  console.error(await page.locator('dialog[open]').allTextContents())
  await page.screenshot({ path: dir + 'demo-failed.png' })
  throw error
} finally {
  await browser.close()
  server.kill()
}
