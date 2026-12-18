import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'

mkdirSync('test-output', { recursive: true })
const server = spawn(process.execPath, ['start.mjs'], { env: { ...process.env, PORT: '4387' } })
await once(server.stdout, 'data')
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
page.setDefaultTimeout(12000)
const errors = []
page.on('pageerror', (err) => {
  errors.push(err)
  console.error(err)
})
const btn = (name) => page.getByRole('button', { name, exact: true })
const click = (name) => btn(name).click()
const shot = (name) => page.screenshot({ path: 'test-output/' + name + '.png', fullPage: true })
const fits = async () =>
  assert.ok(
    await page.evaluate(
      () =>
        document.body.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('dialog')].every((d) => d.scrollWidth <= d.clientWidth),
    ),
  )
const saved = () => page.getByText('Kaydedildi', { exact: true }).waitFor()
const tracksOff = () =>
  page.waitForFunction(() => window.inputs.every((track) => track.readyState === 'ended'))
try {
  await page.addInitScript(() => {
    const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    window.inputs = []
    navigator.mediaDevices.getUserMedia = async (options) => {
      if (options.video) throw Error('camera requested')
      if (window.deny) throw new DOMException('Denied', 'NotAllowedError')
      const stream = await get(options)
      window.inputs.push(...stream.getTracks())
      return stream
    }
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (...args) {
      if (window.full && this.name === 'chunks' && args[0].index === 1)
        throw new DOMException('Quota', 'QuotaExceededError')
      return add.apply(this, args)
    }
  })
  await page.goto('http://127.0.0.1:4387/')
  await saved()
  await fits()
  await page.locator('.clip').nth(2).click()
  await page.reload()
  await page.waitForSelector('.clip.current')
  assert.equal(await page.locator('.clip').nth(2).getAttribute('aria-pressed'), 'true')
  await click('Boş proje')
  await saved()
  await page.evaluate(() => (window.deny = true))
  await btn('Ses kaydet').focus()
  await page.keyboard.press('Enter')
  await btn('Yeniden dene').waitFor()
  assert.ok(await btn('Ses yükle').isEnabled())
  await fits()
  await page.evaluate(() => (window.deny = false))
  await click('Prova')
  await page.getByRole('meter').waitFor()
  await click('5 saniye prova yap')
  await page.keyboard.press('Escape')
  await tracksOff()
  await click('Prova')
  await page.getByRole('meter').waitFor()
  await page.locator('dialog select').selectOption({ index: 1 })
  await click('5 saniye prova yap')
  await page.getByText(/dBFS/).waitFor()
  await fits()
  await shot('mic-test')
  await page.waitForSelector('dialog audio')
  await tracksOff()
  await page.locator('audio').evaluate((audio) => audio.play())
  await click('Kayda geç')
  await page.waitForSelector('.stop')
  await page.waitForTimeout(1400)
  await fits()
  await page.locator('.stop').click()
  await click('Kaydı dinle')
  await page.getByTitle('Duraklat', { exact: true }).click()
  await tracksOff()
  console.log(
    'Resume, keyboard, denial, device change, cancel, rehearsal, recording and preview passed',
  )
  for (const reason of ['disconnect', 'quota']) {
    await click('Kaydı düzenle')
    await click('Ses kaydet')
    await click('Kayda başla')
    await page.waitForSelector('.stop')
    if (reason === 'quota') await page.evaluate(() => (window.full = true))
    else {
      await page.waitForTimeout(1300)
      await page.evaluate(() => window.inputs.at(-1).dispatchEvent(new Event('ended')))
    }
    await page.getByText(/Oynatılabilir son nokta/).waitFor()
    await tracksOff()
    const download = page.waitForEvent('download')
    await click('Ham sesi indir')
    assert.ok(!(await (await download).failure()))
    page.once('dialog', (d) => d.accept())
    await click('Sil')
    await page.locator('dialog').waitFor({ state: 'hidden' })
    assert.ok(await btn('Kaydı düzenle').isVisible())
    console.log(reason, 'original preserved, partial download passed')
  }
  await page.reload()
  await page.waitForSelector('.audio')
  await page.setViewportSize({ width: 1366, height: 840 })
  await shot('studio-voice')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.kill()
}
