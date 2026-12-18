import { chromium } from 'playwright'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
mkdirSync('test-output', { recursive: true })
// Only this diagnostic needs FFmpeg. Changes of pitch reveal wrong trim offsets or a restart at the chunk boundary.
execFileSync('ffmpeg', [
  '-v',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'sine=frequency=440:duration=0.8',
  '-f',
  'lavfi',
  '-i',
  'sine=frequency=880:duration=5.2',
  '-f',
  'lavfi',
  '-i',
  'sine=frequency=220:duration=1.5',
  '-filter_complex',
  '[0:a][1:a][2:a]concat=n=3:v=0:a=1[a]',
  '-map',
  '[a]',
  '-ar',
  '48000',
  'test-output/tone.wav',
])
const server = spawn(process.execPath, ['start.mjs'], { env: { ...process.env, PORT: '4383' } })
await once(server.stdout, 'data')
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
try {
  const p = await browser.newPage()
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  await p.goto('http://127.0.0.1:4383/')
  await click('Yeni proje')
  await p.locator('dialog select').first().selectOption('blank')
  await p.getByLabel('Proje adı').fill('Ses testi')
  await click('Proje oluştur')
  await p.locator('.voice input[type=file]').setInputFiles('test-output/tone.wav')
  await p.getByText('Kaydı düzenle').waitFor()
  await click('Kaydı düzenle')
  await p.getByLabel('Baştan kes (sn)').fill('0.8')
  await p.getByLabel('Sahne süresi (sn)').fill('5.4')
  await click('Uygula')
  await click('Dışa aktar')
  await p
    .getByText(/Başlıkları ve varsa/)
    .locator('input')
    .check()
  await p.getByLabel('Çözünürlük', { exact: true }).last().selectOption('720')
  await click('Videoyu oluştur')
  await p.getByText('Videoyu indir').waitFor({ timeout: 90000 })
  const download = p.waitForEvent('download')
  await p.getByText('Videoyu indir').click()
  await (await download).saveAs('test-output/mix.mp4')
  const raw = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', 'test-output/mix.mp4', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'],
    { maxBuffer: 2e6 },
  )
  const data = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4)
  const hz = (t) => {
    let count = 0
    for (let i = Math.round(t * 48000); i < Math.round(t * 48000) + 4800; i++)
      if (data[i] < 0 && data[i + 1] >= 0) count++
    return count * 10
  }
  const freq = [0.04, 4.95, 5.05, 5.25].map(hz)
  assert.ok(Math.abs(data.length / 48000 - 5.4) < 0.05)
  console.log('Audio duration (s), measured frequencies (Hz)', data.length / 48000, freq)
  for (const [i, target] of [880, 880, 880, 220].entries()) assert.ok(Math.abs(freq[i] - target) <= 10)
} finally {
  await browser.close()
  server.kill()
}
