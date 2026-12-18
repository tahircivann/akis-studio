import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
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
    return {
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
  await page.waitForTimeout(seconds * 1000)
  const during = await state()
  console.log('Forced close after', seconds, 'seconds', during)
  assert.ok(
    during.ordered && during.sessions === 1 && during.chunks > 1 && during.original === before.original,
  )
  const other = await open()
  assert.equal(await other.locator('.recovery').count(), 0)
  await other.close()
  await page.close({ runBeforeUnload: false })
  page = await open()
  await click('Yarım kalan kaydı incele')
  await page.getByText(/Oynatılabilir son nokta/).waitFor()
  const label = await page.locator('dialog .mint').innerText()
  console.log(label)
  const [, m, s] = label.match(/(\d+):(\d+(?:\.\d+)?)/)
  assert.ok(Number(m) * 60 + Number(s) >= seconds - 2)
  await page.screenshot({ path: 'test-output/recovered.png' })
  const download = page.waitForEvent('download')
  await click('Ham sesi indir')
  assert.ok(!(await (await download).failure()))
  await click('Yeni projeye kurtar')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await page.reload()
  await page.waitForSelector('.audio')
  const after = await state()
  console.log('Restored', after)
  assert.deepEqual(after, { ...before, projects: 2 })
  assert.equal(await page.locator('.recovery').count(), 0)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.kill()
}
