import { chromium } from 'playwright'
import { createServer } from 'node:https'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
import assert from 'node:assert/strict'
const dir = 'test-output/'
mkdirSync(dir, { recursive: true })
execFileSync(
  'openssl',
  [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-keyout',
    dir + 'key.pem',
    '-out',
    dir + 'cert.pem',
    '-days',
    '1',
    '-subj',
    '/CN=localhost',
  ],
  { stdio: 'ignore' },
)
const server = createServer(
  { cert: readFileSync(dir + 'cert.pem'), key: readFileSync(dir + 'key.pem') },
  (req, res) => {
    const path = new URL(req.url, 'http://127.0.0.1').pathname
    if (!/^\/studio\/[A-Za-z0-9._/-]*$/.test(path) || path.includes('..'))
      return res.writeHead(404).end()
    const file = 'dist/' + (path.slice(8) || 'index.html')
    if (!existsSync(file)) return res.writeHead(404).end()
    res.setHeader(
      'Content-Type',
      {
        '.html': 'text/html; charset=utf-8',
        '.css': 'text/css',
        '.js': 'text/javascript',
        '.svg': 'image/svg+xml',
        '.woff2': 'font/woff2',
        '.wasm': 'application/wasm',
        '.json': 'application/json',
      }[extname(file)] || 'application/octet-stream',
    )
    res.end(readFileSync(file))
  },
)
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})
const page = await browser.newPage({
  ignoreHTTPSErrors: !process.env.PAGES_URL,
  viewport: { width: 1440, height: 900 },
})
const errors = []
page.on('pageerror', (err) => {
  errors.push(err)
  console.log(err)
})
page.on('console', (m) => {
  if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 200))
})
page.setDefaultTimeout(20000)
const btn = (name) => page.getByRole('button', { name, exact: true })
const click = async (name) => btn(name).click()
const shot = async (n) => page.screenshot({ path: dir + n + '.png', fullPage: true })
try {
  await page.goto(
    process.env.PAGES_URL ||
      process.env.LOCAL_URL ||
      'https://127.0.0.1:' + server.address().port + '/studio/',
  )
  await page.waitForSelector('canvas')
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [390, 844],
    [320, 620],
  ]) {
    await page.setViewportSize({ width, height })
    await shot(width)
    assert.ok(
      await page.evaluate(() => document.body.scrollWidth <= window.innerWidth),
      'overflow ' + width,
    )
  }
  await page.setViewportSize({ width: 1366, height: 840 })
  assert.ok(await page.evaluate(() => window.isSecureContext))
  await page.getByTitle('Shorts önizlemesi').click()
  await shot('vertical')
  await page.getByTitle('Yatay önizleme').click()
  await click('Yeni proje')
  await page.getByLabel('Proje adı').fill('Genel API')
  const note = page.locator('dialog textarea')
  await note.fill('https://private.org')
  await page.locator('.warn').waitFor()
  await note.fill('Başlangıç | API bir istek alır.\nSonuç | SQL sorgusu çalışır.')
  await page.getByRole('checkbox').check()
  await click('Proje oluştur')
  await click('Ses kaydet')
  await page.waitForSelector('.stop')
  await page.getByTitle('Kaydı duraklat').click()
  await page.getByTitle('Okuma ekranı').click()
  await page.locator('dialog .reading').waitFor()
  await page.keyboard.press('Escape')
  await page.getByTitle('Kayda devam et').click()
  await page.waitForTimeout(1250)
  await page.locator('.stop').click()
  await click('Kaydı düzenle')
  await page.locator('dialog input').first().fill('0.2')
  await page.getByLabel('Sahne süresi (sn)').fill('1.6')
  await click('Dinle')
  await page.waitForTimeout(140)
  await click('Dinle')
  await shot('wave')
  await click('Uygula')
  await page.getByTitle('Altyazılar', { exact: true }).click()
  // The recording already got captions from the narration (S40).
  assert.equal(await page.locator('dialog textarea').first().inputValue(), 'API bir istek alır.')
  await click('Satır ekle')
  await page.locator('dialog textarea').last().fill('https://example.org')
  assert.ok(await btn('Uygula').isDisabled())
  await page.locator('dialog textarea').last().fill('Veritabanına erişim')
  await click('Uygula')
  await page.locator('.clip').nth(1).click()
  await page.getByLabel('Süre (sn)', { exact: true }).last().fill('1.5')
  await page.keyboard.press('Enter')
  await page.getByTitle('Sahneyi çoğalt').click()
  assert.equal(await page.locator('.clip').count(), 3)
  await page.getByTitle('Sahneyi sil').click()
  await click('Sil')
  await page.getByTitle('Geri al', { exact: true }).click()
  assert.equal(await page.locator('.clip').count(), 3)
  await page.getByTitle('Yinele', { exact: true }).click()
  await page.getByText('Kaydedildi', { exact: true }).waitFor()
  await page.reload()
  await page.waitForSelector('canvas')
  assert.equal(await page.locator('.clip').count(), 2)
  assert.equal(
    await page
      .locator('.time')
      .innerText()
      .then((s) => s.includes('00:03')),
    true,
  )
  await page.getByTitle('Oynat', { exact: true }).click()
  await page.waitForTimeout(450)
  await page.getByTitle('Duraklat').click()
  await click('Mülakat')
  await click('Provaya başla')
  await page.locator('dialog').getByText('Cevabı göster').click()
  await page.locator('dialog').getByText('Tekrar et').click()
  await page.keyboard.press('Escape')
  await shot('daily')
  await click('Cevabı göster')
  await click('Biliyorum')
  await page.getByTitle('Kartı düzenle').click()
  await page.locator('dialog input').fill('Neden?')
  await click('Kaydet')
  await page.getByText('Neden?', { exact: true }).waitFor()
  await click('Projelerim')
  const backup = page.waitForEvent('download')
  await page.getByTitle('Yedek indir').first().click()
  await (await backup).saveAs(dir + 'sample.akis')
  await page.locator('input[type=file]').setInputFiles(dir + 'sample.akis')
  await page.getByText('Kaydı düzenle').waitFor()
  await click('Kaydı düzenle')
  assert.equal(await page.getByLabel('Sahne süresi (sn)').inputValue(), '1.6')
  assert.equal(await page.getByLabel('Baştan kes (sn)').inputValue(), '0.2')
  await page.keyboard.press('Escape')
  console.log('Audio capture, cut, save, reload, review and restore OK')
  for (const format of ['mp4', 'webm']) {
    await click('Dışa aktar')
    if (format === 'mp4') {
      await click('Shorts · 9:16')
      await page.locator('.shortSelect input').last().uncheck()
      await shot('shorts')
      assert.ok(await page.getByText('Altyazıları videoda göster').isVisible())
    }
    await page
      .getByText(/Başlıkları ve varsa/)
      .locator('input')
      .check()
    await page.getByLabel('Biçim', { exact: true }).last().selectOption(format)
    if (format === 'webm')
      await page.getByLabel('Çözünürlük', { exact: true }).last().selectOption('720')
    await click('Videoyu oluştur')
    await page.locator('dialog video, dialog .warn').waitFor({ timeout: 95000 })
    if (await page.locator('dialog .warn').count())
      throw Error(await page.locator('dialog .warn').innerText())
    if (format === 'mp4') {
      const video = page.locator('dialog video')
      await page.waitForFunction(() => document.querySelector('dialog video')?.videoWidth)
      assert.deepEqual(await video.evaluate((v) => [v.videoWidth, v.videoHeight]), [1080, 1920])
      const sub = page.waitForEvent('download')
      await click('SRT indir')
      const path = await (await sub).path()
      assert.ok(readFileSync(path, 'utf8').includes('Veritabanına erişim'))
    }
    const d = page.waitForEvent('download')
    await page.getByText('Videoyu indir').click()
    await (await d).saveAs(dir + 'out.' + format)
    console.log('Created ' + format)
    await page.locator('dialog footer button').first().click()
  }
  if (process.env.DEMO) {
    await click('Projelerim')
    await page.locator('.entry').last().click()
    await click('Dışa aktar')
    await page
      .getByText(/Başlıkları ve varsa/)
      .locator('input')
      .check()
    await page.getByLabel('Çözünürlük', { exact: true }).last().selectOption('720')
    await click('Videoyu oluştur')
    await page.locator('dialog video, dialog .warn').waitFor({ timeout: 180000 })
    if (await page.locator('dialog .warn').count())
      throw Error(await page.locator('dialog .warn').innerText())
    const d = page.waitForEvent('download')
    await page.getByText('Videoyu indir').click()
    await (await d).saveAs(dir + 'Ornek.mp4')
    console.log('Demo ready')
    await page.locator('dialog footer button').first().click()
  }
  await click('Yeni proje')
  if (process.env.PAGES_URL) {
    assert.equal(await page.locator('dialog option[value=ai]').count(), 0)
    assert.ok(new URL(page.url()).protocol === 'https:')
    console.log('Deployed Pages site verified, localhost integration disabled')
  } else {
    let seen = 0
    await page.route('http://127.0.0.1:11434/api/generate', async (route) => {
      const req = route.request()
      if (req.method() !== 'POST')
        return route.fulfill({
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type',
          },
        })
      seen++
      const query = req.postDataJSON()
      assert.equal(query.stream, false)
      assert.equal(query.format.type, 'object')
      assert.ok(query.options.num_predict <= 1800)
      await route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: {
          eval_count: 10,
          prompt_eval_count: 20,
          response: JSON.stringify({
            scenes: ['Model taslağı', 'Mesajı al', 'Yanıtı döndür'].map((title) => ({
              title,
              notes: 'Örnek',
              seconds: 10,
              kind: 'queue',
            })),
            cards: Array.from({ length: 5 }, (_, i) => ({ q: 'Soru ' + i, a: 'Yanıt ' + i })),
          }),
        },
      })
    })
    await page.locator('dialog select').selectOption('ai')
    await click('Tam · 850 token')
    await page
      .locator('dialog input[type=text], dialog input:not([type])')
      .first()
      .fill('Mesaj kuyruğu')
    await page.locator('dialog textarea').fill('Olay teslimatı')
    await page.getByRole('checkbox').check()
    await click('Proje oluştur')
    await page.getByText('Model taslağı', { exact: true }).waitFor()
    assert.equal(seen, 1)
    await page.getByTitle('Ayarlar', { exact: true }).click()
    await page.getByText(/30 \/ 10000 token/).waitFor()
    console.log('Local model contract and token tracking with a mocked endpoint OK')
    await page.keyboard.press('Escape')
    await page.unroute('http://127.0.0.1:11434/api/generate')
    await page.route('http://127.0.0.1:11434/api/generate', (r) => r.abort())
    await click('Yeni proje')
    await page.locator('dialog select').selectOption('ai')
    await page.getByLabel('Proje adı').fill('Yedek konu')
    const fallbackNote = page.locator('dialog textarea')
    await fallbackNote.fill('Kuyrukta bekleme süresi')
    await page.getByRole('checkbox').check()
    await click('Proje oluştur')
    await click('Notlarımı koru ve şablona geç')
    assert.equal(await fallbackNote.inputValue(), 'Kuyrukta bekleme süresi')
    await click('Proje oluştur')
    await page.locator('.projectTitle').getByText('Yedek konu').waitFor()
    console.log('Offline fallback preserves notes')
  }
  assert.deepEqual(errors, [])
} catch (e) {
  await shot('failed')
  console.log((await page.locator('body').innerText()).slice(-500))
  throw e
} finally {
  await browser.close()
  server.close()
}
