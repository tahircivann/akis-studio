import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
mkdirSync('test-output', { recursive: true })
const server = spawn(process.execPath, ['start.mjs'], { env: { ...process.env, PORT: '4386' } })
await once(server.stdout, 'data')
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
ctx.setDefaultTimeout(12000)
const url = 'http://127.0.0.1:4386/'
let page
const errors = []
async function open() {
  const p = await ctx.newPage()
  p.on('pageerror', (err) => {
    errors.push(err)
    console.error(err)
  })
  await p.goto(url)
  await p.waitForSelector('canvas')
  return p
}
const click = (name) => page.getByRole('button', { name, exact: true }).click()
const state = () =>
  page.evaluate(async () => {
    const db = await new Promise((r) => {
      const q = indexedDB.open('akis-studio')
      q.onsuccess = () => r(q.result)
    })
    const rows = (store) =>
      new Promise((r) => {
        const q = db.transaction(store).objectStore(store).getAll()
        q.onsuccess = () => r(q.result)
      })
    const projects = await rows('projects')
    const chunks = await rows('chunks')
    const sessions = await rows('sessions')
    db.close()
    const digest = async (blob) =>
      blob
        ? Array.from(
            new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())),
            (b) => b.toString(16).padStart(2, '0'),
          ).join('')
        : null
    const saved = chunks.length
      ? new Blob(chunks.map((c) => c.data))
      : projects.find((p) => p.scenes.length === 1)?.scenes[0].voice
    return {
      sha: await digest(saved),
      bytes: saved?.size ?? 0,
      originalSha: await digest(projects.find((p) => p.scenes.length > 1)?.scenes[0].voice),
      projects: projects.length,
      original: projects.find((p) => p.scenes.length > 1)?.scenes[0].voice?.size,
      chunks: chunks.length,
      sessions: sessions.length,
      ordered: chunks.every((c, i) => c.index === i),
    }
  })
try {
  page = await open()
  await click('Ses kaydet')
  await page.waitForSelector('.stop')
  await page.waitForTimeout(1600)
  await page.locator('.stop').click()
  await page.waitForSelector('.audio')
  const before = await state()
  console.log('First take', before)
  assert.ok(before.original > 0 && before.sessions === 0 && before.chunks === 0)
  await click('Kaydı düzenle')
  await click('Ses kaydet')
  await click('Kayda başla')
  await page.waitForSelector('.stop')
  const seconds = Number(process.env.CRASH_AFTER || 60)
  const start = Date.now()
  await page.keyboard.press('1')
  await page.waitForTimeout(Math.min(2000, seconds * 500))
  const other = await open()
  assert.equal(await other.locator('.recovery').count(), 0)
  await other.close()
  await page.waitForTimeout(Math.max(0, seconds * 1000 - (Date.now() - start)))
  const during = await state()
  console.log('Forced close after', seconds, 'seconds', during)
  assert.ok(
    during.ordered && during.sessions === 1 && during.chunks > 1 && during.original === before.original,
  )
  await page.close({ runBeforeUnload: false })
  page = await open()
  await click('Yarım kalan kaydı incele')
  await page.getByText(/Oynatılabilir son nokta/).waitFor()
  const label = await page.locator('dialog .mint').innerText()
  console.log(label)
  const [, m, s] = label.match(/(\d+):(\d+(?:\.\d+)?)/)
  await page.screenshot({ path: 'test-output/recovered.png' })
  const download = page.waitForEvent('download')
  await click('Ham sesi indir')
  const raw = await download
  assert.ok(!(await raw.failure()))
  await raw.saveAs('test-output/interrupted.webm')
  const file = readFileSync('test-output/interrupted.webm')
  const hash = (buffer) => createHash('sha256').update(buffer).digest('hex')
  // An extra chunk can arrive between inspecting IndexedDB and closing the tab.
  assert.equal(hash(file.subarray(0, during.bytes)), during.sha)
  await click('Yeni projeye kurtar')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await page.reload()
  await page.waitForSelector('.audio')
  await page.getByTitle('İşaretler', { exact: true }).click()
  assert.equal(await page.getByLabel('İşaret zamanı (sn)').count(), 1)
  await page.keyboard.press('Escape')
  const after = await state()
  console.log('Restored', after)
  assert.deepEqual(after, { ...before, projects: 2, sha: hash(file), bytes: file.length })
  console.log('Persisted prefix, raw download and recovered voice match byte for byte')
  assert.equal(await page.locator('.recovery').count(), 0)
  assert.ok(Number(m) * 60 + Number(s) >= seconds - 2)
  // Two interrupted replacements must remain independently selectable.
  for (let i = 0; i < 2; i++) {
    await click('Kaydı düzenle')
    await click('Ses kaydet')
    await click('Kayda başla')
    await page.waitForSelector('.stop')
    await page.waitForTimeout(1400)
    await page.close({ runBeforeUnload: false })
    page = await open()
  }
  await page.locator('.recovery').nth(1).click()
  await click('Yeni projeye kurtar')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await page.reload()
  await page.waitForSelector('.recovery')
  const remaining = await state()
  assert.equal(remaining.sessions, 1)
  assert.ok(remaining.chunks > 0 && remaining.ordered)
  assert.equal(remaining.projects, 3)
  assert.equal(remaining.originalSha, before.originalSha)
  console.log('Other interrupted session retained')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.kill()
}
