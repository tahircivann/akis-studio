import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { strToU8, zipSync } from 'fflate'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

const server = spawn(process.execPath, ['start.mjs'], { env: { ...process.env, PORT: '4384' } })
await once(server.stdout, 'data')
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const page = await browser.newPage()
const logs = []
const requests = []
const downloads = []
page.on('console', (m) => logs.push(m.text()))
page.on('pageerror', (err) => logs.push(err.message))
page.on('request', (req) => {
  if (req.url().includes('11434')) requests.push(req.url())
})
page.on('download', (d) => downloads.push(d.suggestedFilename()))
page.setDefaultTimeout(10000)
const btn = (name) => page.getByRole('button', { name, exact: true })
const click = (name) => btn(name).click()
const title = (name) => page.getByTitle(name, { exact: true }).click()
const notes = page.getByLabel('Konuşma notları', { exact: true })
const saved = () => page.getByText('Kaydedildi', { exact: true }).waitFor()
const projects = () =>
  page.evaluate(async () => {
    const db = await new Promise((r) => {
      const q = indexedDB.open('akis-studio')
      q.onsuccess = () => r(q.result)
    })
    const rows = await new Promise((r) => {
      const q = db.transaction('projects').objectStore('projects').getAll()
      q.onsuccess = () => r(q.result)
    })
    db.close()
    return rows
  })
const privateName = 'Ihlamur Adası'
const safe = 'Güvenli bir konu'
const blocked = async () => {
  await page
    .getByText(/Kayıt bekliyor/)
    .first()
    .waitFor()
  assert.ok(await btn('Dışa aktar').isDisabled())
  assert.ok(await btn('Projelerim').isDisabled())
  assert.doesNotMatch(await page.locator('main > .warn').innerText(), /Ihlamur|uydurma/)
  const list = await projects()
  assert.doesNotMatch(JSON.stringify(list), /Ihlamur|uydurma/)
  assert.equal(list[0].scenes[0].notes, safe)
}
try {
  await page.goto('http://127.0.0.1:4384/')
  await saved()
  await title('Ayarlar')
  await page.getByLabel('Ek yasaklı sözcükler').fill(privateName)
  await click('Kaydet')
  await notes.fill(safe)
  await saved()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.evaluate((v) => navigator.clipboard.writeText(v), privateName)
  await notes.focus()
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+v')
  await blocked()
  await click('Taslağı geri al')
  assert.equal(await notes.inputValue(), safe)
  await title('Proje adını düzenle')
  await page.getByLabel('Proje adı', { exact: true }).fill(privateName)
  await page.keyboard.press('Enter')
  await blocked()
  await title('Geri al')
  await saved()
  await title('Yinele')
  await blocked()
  await page.reload()
  await saved()
  assert.equal(await notes.inputValue(), safe)
  await click('Ayarları aç')
  const heading = page.getByLabel('Sahne başlığı')
  await heading.fill('token=uydurma')
  await blocked()
  await heading.fill('İstek')
  await saved()
  await title('Altyazılar')
  for (const [i, t] of ['Ihlamur', 'Adası'].entries()) {
    await click('Satır ekle')
    await page.locator('dialog textarea').nth(i).fill(t)
  }
  for (const name of ['SRT', 'VTT', 'Uygula']) assert.ok(await btn(name).isDisabled())
  await page.keyboard.press('Escape')
  await click('Yeni proje')
  await page.locator('dialog select').selectOption('ai')
  await page.getByLabel('Proje adı', { exact: true }).fill('Yeni video')
  await page.getByLabel('Genelleştirilmiş notlar').fill('to\nken=uydurma')
  await page.getByRole('checkbox').check()
  assert.ok(await btn('Proje oluştur').isDisabled())
  await page.keyboard.press('Escape')
  await click('Projelerim')
  const project = {
    name: 'Örnek',
    cards: [],
    scenes: [
      {
        title: 'Test',
        kind: 'text',
        notes: '',
        seconds: 2,
        code: { lang: 'ts', text: privateName, links: [], zoom: true, first: 0, layout: 'stack' },
      },
    ],
  }
  const bytes = zipSync({ 'project.json': strToU8(JSON.stringify(project)) }, { level: 0 })
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'proje.akis', mimeType: 'application/zip', buffer: Buffer.from(bytes) })
  await page
    .locator('.warn')
    .getByText(/Kod/)
    .or(page.getByText(/Kod · Yasaklı/))
    .first()
    .waitFor()
  assert.equal((await projects()).length, 1)
  await click('Stüdyo')
  await notes.fill('Düzeltilmiş metin')
  await saved()
  await page.reload()
  await saved()
  assert.equal(await notes.inputValue(), 'Düzeltilmiş metin')
  await title('Kod')
  await page.locator('dialog textarea').fill(privateName)
  await page.getByText(/Bu metin kaydedilmedi/).waitFor()
  await page.keyboard.press('Escape')
  await title('Altyazılar')
  await page.locator('.terms summary').click()
  await page.locator('.terms input[type=checkbox]').first().check()
  await page.getByLabel('Duyulan').first().fill(privateName)
  await page.getByText(/Sözlük kaydedilmedi/).waitFor()
  assert.doesNotMatch(await page.evaluate(() => localStorage.getItem('akis-terms') || ''), /Ihlamur/)
  await page.keyboard.press('Escape')
  await click('Yeni proje')
  await page.locator('dialog select').selectOption('question')
  await page.getByLabel('Teknik soru', { exact: true }).fill('Neden iki sipariş oluştu?')
  await page.getByLabel('Hedef izleyici').fill(privateName)
  assert.ok(await btn('Proje oluştur').isDisabled())
  await page.getByLabel('Hedef izleyici').fill('Geliştiriciler')
  await click('Proje oluştur')
  await saved()
  await click('Sahne planı')
  await page.getByLabel('Kaynak', { exact: true }).first().fill('https://example.org/?token=uydurma')
  await page.locator('dialog [role=alert]').waitFor()
  assert.ok(await btn('Yerel modelden not taslağı iste').isDisabled())
  assert.doesNotMatch(JSON.stringify(await projects()), /Ihlamur|uydurma/)
  await page.getByLabel('Kaynak', { exact: true }).first().fill('https://example.org/docs')
  await page.locator('dialog [role=alert]').waitFor({ state: 'hidden' })
  await page.keyboard.press('Escape')
  await saved()
  await click('Yeni proje')
  await page.locator('dialog select').first().selectOption('pilot')
  await click('Proje oluştur')
  await saved()
  assert.ok((await projects()).some((p) => p.plan && p.scenes.some((s) => s.code)))
  console.log('Pilot, glossary, code and plan privacy passed')
  assert.doesNotMatch(logs.join(' '), /Ihlamur|uydurma/)
  assert.deepEqual(requests, [])
  assert.deepEqual(downloads, [])
  console.log('Paste, undo, redo, reload, split cues, model input, unsafe backup and clean save passed')
} finally {
  await browser.close()
  server.kill()
}
