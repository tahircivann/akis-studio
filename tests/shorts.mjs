import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
mkdirSync('test-output', { recursive: true })
const server = spawn(process.execPath, ['start.mjs'], { env: { ...process.env, PORT: '4367' } })
await once(server.stdout, 'data')
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const p = await browser.newPage({ viewport: { width: 1366, height: 840 } })
p.setDefaultTimeout(30000)
const click = (name) => p.getByRole('button', { name, exact: true }).click()
try {
  await p.goto('http://127.0.0.1:4367/')
  await click('Yeni proje')
  await p.locator('dialog select').first().selectOption('lesson')
  await p.locator('dialog select').last().selectOption('Dayanıklı API tasarımı')
  await click('Proje oluştur')
  await p.getByTitle('Shorts önizlemesi').click()
  const ss = [
    'Her istek kotadan bir hak kullanır.',
    'Kota bittiğinde istemci beklemeli.',
    'Başarılı çağrıyı yeniden gönderme.',
    'Geçici hatada bekleme süresini artır.',
    'Sağlıklı servise istekler geçer.',
    'Devre açılırsa yeni istekleri durdur.',
  ]
  for (const [i, text] of ss.entries()) {
    await p.locator('.clip').nth(i).click()
    await p.locator('.stepper input').fill(i === 3 ? '8' : '3.5')
    await p.keyboard.press('Enter')
    await p.getByTitle('Altyazılar', { exact: true }).click()
    await click('Satır ekle')
    await p.locator('dialog textarea').fill(text)
    await p.getByLabel('Bitiş 1').fill(i === 3 ? '8' : '3.5')
    await click('Uygula')
    await p.locator('.screen canvas').screenshot({ path: 'test-output/scene-' + i + '.png' })
  }
  await p.getByTitle('Yatay önizleme').click()
  for (const i of [1, 3, 5]) {
    await p.locator('.clip').nth(i).click()
    await p.locator('.screen canvas').screenshot({ path: 'test-output/landscape-' + i + '.png' })
  }
  await p.getByTitle('Shorts önizlemesi').click()
  await click('Dışa aktar')
  await p
    .getByText(/Başlıkları ve varsa/)
    .locator('input')
    .check()
  await click('Videoyu oluştur')
  await p.waitForFunction(() => document.querySelector('dialog video')?.videoWidth, undefined, {
    timeout: 180000,
  })
  const v = await p.locator('video').evaluate((v) => [v.videoWidth, v.videoHeight, v.duration])
  assert.deepEqual(v, [1080, 1920, 25.5])
  for (const [name, ext] of [
    ['Videoyu indir', 'mp4'],
    ['SRT indir', 'srt'],
    ['VTT indir', 'vtt'],
  ]) {
    const save = p.waitForEvent('download')
    await p.getByText(name, { exact: true }).click()
    await (await save).saveAs('test-output/Dayanikli-API.' + ext)
  }
  await p.locator('dialog footer button').first().click()
  await click('Projelerim')
  const project = p.waitForEvent('download')
  await p.getByTitle('Yedek indir').first().click()
  const path = 'test-output/Dayanikli-API.akis'
  await (await project).saveAs(path)
  await p.locator('input[type=file]').setInputFiles(path)
  await p.waitForSelector('.clip')
  assert.equal(await p.locator('.clip').count(), 6)
  await p.getByTitle('Altyazılar', { exact: true }).click()
  assert.equal(await p.locator('dialog textarea').inputValue(), ss[0])
  console.log('Shorts · ' + v.join(' · '))
} finally {
  await browser.close()
  server.kill()
}
