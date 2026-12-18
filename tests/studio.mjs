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
    // Simulate missing microphone frames while the recording timer still advances.
    const decode = OfflineAudioContext.prototype.decodeAudioData
    OfflineAudioContext.prototype.decodeAudioData = async function (...args) {
      if (window.shortTake) return this.createBuffer(1, 4800, 48000)
      return decode.apply(this, args)
    }
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args)
      if (window.rejectTake && this.name === 'projects') {
        request.onsuccess = () => this.transaction.abort()
      }
      return request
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
  await click('Yeni proje')
  await page.getByRole('button', { name: /Son projeye dön/ }).click()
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
  await page.waitForTimeout(530)
  await page.keyboard.press('1')
  await page.getByTitle('Kaydı duraklat').click()
  await page.keyboard.press('2')
  await page.getByTitle('Kayda devam et').click()
  await page.waitForTimeout(920)
  await page.keyboard.press('4')
  await page.waitForTimeout(700)
  await fits()
  await page.locator('.stop').click()
  await click('Kaydı dinle')
  await page.getByTitle('Duraklat', { exact: true }).click()
  await tracksOff()
  console.log(
    'Resume, keyboard, denial, device change, cancel, rehearsal, recording and preview passed',
  )
  for (const reason of ['disconnect', 'short', 'rollback', 'quota']) {
    await click('Kaydı düzenle')
    await click('Ses kaydet')
    await click('Kayda başla')
    await page.waitForSelector('.stop')
    if (reason === 'short') {
      await page.waitForTimeout(1700)
      await page.evaluate(() => (window.shortTake = true))
      await page.locator('.stop').click()
      await page.getByText(/kayıt süresinden yaklaşık/).waitFor()
      await page.evaluate(() => (window.shortTake = false))
    } else if (reason === 'quota') await page.evaluate(() => (window.full = true))
    else {
      await page.waitForTimeout(1300)
      if (reason === 'rollback') {
        await page.evaluate(() => (window.rejectTake = true))
        await page.locator('.stop').click()
      } else await page.evaluate(() => window.inputs.at(-1).dispatchEvent(new Event('ended')))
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
  await page.getByTitle('İşaretler', { exact: true }).click()
  const marks = page.getByLabel('İşaret zamanı (sn)')
  assert.equal(await marks.count(), 2)
  assert.ok(Number(await marks.nth(1).inputValue()) > Number(await marks.first().inputValue()))
  await page.keyboard.press('Escape')
  await page.getByTitle('Cümle düzelt').click()
  await click('Yeniden oku')
  await click('Okumaya başla')
  await page.locator('dialog [role=meter]').waitFor()
  await page.waitForTimeout(1100)
  await click('Kaydı bitir')
  await click('Yeni okumayı uygula')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await tracksOff()
  const duration = Number(await page.locator('.seek').getAttribute('max'))
  await click('Dışa aktar')
  await page
    .getByText(/Başlıkları ve varsa/)
    .locator('input')
    .check()
  await page.getByLabel('Çözünürlük', { exact: true }).last().selectOption('720')
  await click('Videoyu oluştur')
  await page.waitForFunction(() => document.querySelector('dialog video')?.videoWidth, undefined, {
    timeout: 60000,
  })
  const exported = await page
    .locator('dialog video')
    .evaluate((v) => ({ width: v.videoWidth, duration: v.duration }))
  assert.equal(exported.width, 1280)
  assert.ok(Math.abs(exported.duration - duration) < 0.05)
  console.log('Sentence edit MP4 duration', duration, exported)
  await page.keyboard.press('Escape')
  await page.getByTitle('Geri al', { exact: true }).click()
  await saved()
  await page.reload()
  await page.waitForSelector('.audio')
  await page.getByTitle('İşaretler', { exact: true }).click()
  assert.equal(await marks.count(), 2)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.recovery').count(), 0)
  console.log('Timed marks, ignored paused key, sentence replacement and undo passed')
  // Existing projects must survive the v1 -> v2 IndexedDB upgrade.
  const legacy = await browser.newPage()
  await legacy.goto('http://127.0.0.1:4387/mark.svg')
  await legacy.evaluate(async () => {
    const db = await new Promise((r) => {
      const q = indexedDB.open('akis-studio', 1)
      q.onupgradeneeded = () => q.result.createObjectStore('projects', { keyPath: 'id' })
      q.onsuccess = () => r(q.result)
    })
    const tx = db.transaction('projects', 'readwrite')
    tx.objectStore('projects').add({
      id: 'demo',
      name: 'Önceki proje',
      scenes: [{ id: 'scene', title: 'Kayıt', kind: 'flow', seconds: 10, notes: 'Yerel anlatım' }],
      cards: [],
      updated: 1,
    })
    await new Promise((r) => (tx.oncomplete = r))
    db.close()
  })
  await legacy.addInitScript(() => {
    navigator.storage.estimate = async () => {
      throw Error()
    }
  })
  await legacy.goto('http://127.0.0.1:4387/')
  await legacy.getByText('Alan tahmini yok').waitFor()
  assert.equal(await legacy.getByLabel('Konuşma notları').inputValue(), 'Yerel anlatım')
  assert.ok(await legacy.getByRole('button', { name: 'Ses kaydet' }).isEnabled())
  console.log('Legacy database migration and unavailable storage estimates passed')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.kill()
}
