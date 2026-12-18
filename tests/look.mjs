import { chromium } from 'playwright'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
const p = await b.newPage()
p.on('pageerror', console.log)
p.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text())
})
await p.goto('http://127.0.0.1:5173/')
await p.waitForSelector('canvas', { timeout: 10000 })
for (const [width, height] of [
  [1440, 960],
  [1280, 800],
  [390, 844],
]) {
  await p.setViewportSize({ width, height })
  await p.waitForTimeout(300)
  await p.screenshot({ path: 'test-output/' + width + '.png', fullPage: true })
}
await b.close()
