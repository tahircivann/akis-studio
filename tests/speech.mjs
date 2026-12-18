import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { once } from 'node:events'
const server = spawn(process.execPath, ['start.mjs'], { env: { ...process.env, PORT: '4366' } })
await once(server.stdout, 'data')
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
try {
  const p = await browser.newPage()
  p.on('pageerror', console.log)
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(-270))
  })
  p.on('response', (r) => {
    if (r.status() > 399 || /\.onnx|wasm/.test(r.url())) console.log(r.status(), r.url())
  })
  const external = []
  p.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:4366/') && r.url().startsWith('http'))
      external.push(r.url())
  })
  await p.goto('http://127.0.0.1:4366/')
  for (const lang of process.argv.slice(2)) {
    await p.locator('.voice input[type=file]').setInputFiles('test-output/' + lang + '.wav')
    await p.locator('.audio').waitFor()
    await p.getByTitle('Altyazılar', { exact: true }).click()
    await p.locator('dialog select').selectOption(lang === 'tr' ? 'turkish' : 'english')
    await p.getByText('Yazıya dök', { exact: true }).click()
    await p.locator('dialog .warn, dialog textarea').first().waitFor({ timeout: 180000 })
    if (await p.locator('dialog .warn').count())
      throw Error(await p.locator('dialog .warn').first().innerText())
    if (await p.locator('.coverageNotice').count())
      console.log(await p.locator('.coverageNotice').innerText())
    console.log(
      lang,
      await p.locator('dialog textarea').evaluateAll((nodes) => nodes.map((n) => n.value)),
    )
    await p.getByText('Uygula', { exact: true }).click()
    await p.locator('.clip').nth(1).click()
  }
  if (external.length) throw Error('external request ' + external)
} finally {
  await browser.close()
  server.kill()
}
