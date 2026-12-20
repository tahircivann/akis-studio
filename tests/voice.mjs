// npm run voice against a fake Voicebox on 127.0.0.1: each sentence comes back as a tone as long
// as the text (0.06 s per character) with silence around it. The voiced episode is then read
// back and checked by the command-line renderer.
import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { tone } from './wav.mjs'
import { fromYaml, mimeOf } from '../src/yaml.ts'
import { sentences } from '../src/script.ts'
import { timeline } from '../src/voice.ts'

const home = mkdtempSync(join(tmpdir(), 'akis-voice-'))
const out = join(home, 'cikti')
let profiles = [
  {
    id: 'p1',
    object: 'voice',
    name: 'Anlatıcı',
    language: 'tr',
    engine: 'chatterbox',
    source: 'profile',
  },
  {
    id: 'kokoro:af',
    object: 'voice',
    name: 'Heart',
    language: 'en',
    engine: 'kokoro',
    source: 'engine',
  },
]
const asked = []
const server = createServer((req, res) => {
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', () => {
    if (req.url === '/v1/audio/voices')
      return res.end(JSON.stringify({ object: 'list', data: profiles }))
    if (req.url === '/v1/audio/speech' && req.method === 'POST') {
      const r = JSON.parse(body)
      asked.push(r)
      if (r.voice !== 'p1')
        return res.writeHead(404).end(JSON.stringify({ error: { message: 'no voice' } }))
      res.setHeader('Content-Type', 'audio/wav')
      return res.end(Buffer.from(tone(r.input.length * 0.06, 0.25)))
    }
    res.writeHead(404).end()
  })
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const url = 'http://127.0.0.1:' + server.address().port
// Asynchronous, so this process can still answer as Voicebox while the command runs.
const exec = (args, env = process.env) =>
  new Promise((done) =>
    execFile(
      process.execPath,
      args,
      { encoding: 'utf8', env, maxBuffer: 1 << 24 },
      (e, stdout, stderr) => done({ status: e ? (e.code ?? 1) : 0, stdout, stderr }),
    ),
  )
const run = (...a) =>
  exec(['--experimental-strip-types', '--no-warnings', 'scripts/voice.mjs', ...a], {
    ...process.env,
    HOME: home,
  })

try {
  const src = 'examples/bolum-01/bolum.yaml'
  // 1. The whole episode.
  let r = await run(src, '--voicebox', url, '--out', out)
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stdout, /Ses · Anlatıcı · chatterbox/)
  assert.match(r.stdout, /9 sahne seslendirildi/)
  const original = fromYaml(readFileSync(src, 'utf8')).project
  const all = original.scenes.flatMap((s) => sentences(s.notes))
  assert.equal(asked.length, all.length, 'her cümle bir istek')
  assert.ok(asked.every((a) => a.response_format === 'wav' && a.model === 'tts-1'))

  const files = readdirSync(out)
  assert.ok(files.includes('bolum.yaml'))
  const media = new Map(
    files
      .filter((f) => f.startsWith('ses-'))
      .map((f) => [f, new Blob([readFileSync(join(out, f))], { type: mimeOf(f) })]),
  )
  assert.equal(media.size, 9)
  const back = fromYaml(readFileSync(join(out, 'bolum.yaml'), 'utf8'), media)
  assert.ok(back.ok, JSON.stringify(back.issues))
  for (const [i, s] of back.project.scenes.entries()) {
    const lines = sentences(original.scenes[i].notes)
    const lengths = lines.map((l) => l.length * 0.06 + 0.06)
    const { spans, seconds } = timeline(lengths)
    assert.equal(s.seconds, seconds, 'sahne ' + (i + 1) + ' süresi')
    assert.ok(s.voice, 'sahne ' + (i + 1) + ' sesi')
    // Every sentence's first caption starts on its speech.
    for (const sp of spans)
      assert.ok(
        s.cues.some((c) => Math.abs(c.from - sp.from) <= 0.05),
        'sahne ' +
          (i + 1) +
          ' altyazısı ' +
          sp.from +
          ' · ' +
          JSON.stringify(s.cues.map((c) => c.from)),
      )
    const before = original.scenes[i].marks ?? []
    const after = s.marks ?? []
    assert.equal(after.length, before.length)
    assert.ok(after.every((m) => m.t >= 0 && m.t < s.seconds))
    // The order of the animations is kept.
    const order = (l) =>
      l
        .map((m, k) => [m.t, k])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1])
        .map((x) => x[1])
    assert.deepEqual(order(after), order(before), 'sahne ' + (i + 1) + ' olay sırası')
  }
  // Traffic that starts with the first sentence stays there and inside the scene.
  const herd = back.project.scenes[4]
  assert.ok(
    herd.diagram.traffic[0].start >= 0.3 && herd.diagram.traffic[0].start < 1,
    'trafik ilk cümleyle',
  )

  // 2. Again: every sentence from the cache, nothing asked.
  asked.length = 0
  r = await run(src, '--voicebox', url, '--out', out)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(asked.length, 0)
  assert.match(r.stdout, /önbellekten/)

  // 3. Mistakes say what to do.
  r = await run(src, '--voicebox', 'http://127.0.0.1:1', '--out', out)
  assert.equal(r.status, 1)
  assert.match(r.stderr, /Voicebox açık değil/)
  r = await run(src, '--voicebox', url, '--voice', 'Yok', '--out', out)
  assert.equal(r.status, 1)
  assert.match(r.stderr, /"Yok" adlı ses yok/)
  profiles = [{ ...profiles[0], language: 'en' }]
  r = await run(src, '--voicebox', url, '--scene', '1', '--out', join(home, 'tek'))
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stderr, /profilinin dili en/)
  assert.match(r.stdout, /1 sahne seslendirildi/)
  r = await run(src, '--voicebox', 'http://10.0.0.2:17493')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /bu bilgisayar/)

  // 4. The voiced episode goes through the renderer's checks with its recordings.
  if (process.env.CHROMIUM_PATH || existsSync('/opt/pw-browsers')) {
    const c = await exec(['scripts/render.mjs', join(out, 'bolum.yaml'), '--check'])
    assert.equal(c.status, 0, c.stderr + c.stdout)
    assert.doesNotMatch(c.stdout, /Bulunamayan/)
    assert.doesNotMatch(c.stdout, /Konuşma metninden altyazı/, 'altyazılar zaten sesten')
    assert.doesNotMatch(c.stderr, /Okunurluk|Gizlilik/)
  }
  console.log('voice: Voicebox ile seslendirme, önbellek, hatalar ve video denetimi geçti')
} finally {
  server.close()
  rmSync(home, { recursive: true, force: true })
}
