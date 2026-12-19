// Document → draft from the command line, with and without a local model. Ollama is replaced
// by a small fake server, so the test checks our side: requests, checks, repair, cache, privacy.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { fromYaml } from '../src/yaml.ts'
import { audit } from '../src/readability.ts'

const dir = mkdtempSync(join(tmpdir(), 'akis-draft-'))
const doc = join(dir, 'runbook.md')
// A generic runbook written the way internal ones are: code-like names everywhere.
writeFileSync(
  doc,
  `# Eski oturumları temizleme

\`SessionSweeper\` aracı \`user_sessions_v2\` tablosundaki ve \`sess-cache-main\` önbelleğindeki eski kayıtları siler.

## Önce kuru çalıştır

Araç hiçbir şey silmeden sayım yapar ve iki deponun sayısını gösterir.

\`\`\`bash
$ sweeper --dry-run --table user_sessions_v2
user_sessions_v2 · 1240 kayıt silinecek
sess-cache-main · 1240 anahtar silinecek
\`\`\`

## Sayıları karşılaştır

1. Veritabanı sayısını not al
2. Önbellek sayısını not al
3. Sayılar farklıysa dur

> [!WARNING]
> Sayılar farklıysa iki depo tutarsız demektir.

## Gerçek silme

Sayılar eşitse komutu kuru bayrağı olmadan çalıştır.

\`\`\`bash
$ sweeper --table user_sessions_v2
Ortam adını yaz: uretim
user_sessions_v2 · 1240 kayıt silindi
\`\`\`

> [!CAUTION]
> Silinen kayıtlar geri gelmez.
`,
)
const internal = ['SessionSweeper', 'user_sessions_v2', 'sess-cache-main']
const home = mkdtempSync(join(tmpdir(), 'akis-home-'))
const run = (...args) =>
  spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--no-warnings', 'scripts/draft.mjs', ...args],
    { encoding: 'utf8', env: { ...process.env, HOME: home } },
  )
const opened = (file) => {
  const text = readFileSync(file, 'utf8')
  const r = fromYaml(text)
  assert.ok(r.ok, JSON.stringify(r.issues))
  return { text, project: r.project }
}

// 1. Without a model: structure only, internal names swapped, valid and readable.
{
  const out = join(dir, 'plain.yaml')
  const r = run(doc, '--no-model', '--out', out)
  assert.equal(r.status, 0, r.stderr)
  const { text, project } = opened(out)
  for (const n of internal) assert.ok(!text.includes(n), n + ' taslakta kaldı')
  for (const n of internal) assert.ok(r.stdout.includes(n + ' →'), n + ' eşlemesi gösterilmedi')
  const marks = project.scenes.flatMap((s) => s.marks ?? [])
  assert.ok(marks.some((m) => m.type === 'term' && m.line === 'ask' && m.reply === 'uretim'))
  assert.ok(marks.some((m) => m.type === 'note' && m.tone === 'danger'))
  assert.ok(marks.some((m) => m.type === 'step' && m.row === 3))
  assert.equal(project.scenes.length, 4)
  assert.deepEqual(audit(project.scenes), [])
  // --keep leaves a general term alone.
  const k = run(doc, '--no-model', '--out', join(dir, 'keep.yaml'), '--keep', 'SessionSweeper')
  assert.equal(k.status, 0)
  assert.ok(readFileSync(join(dir, 'keep.yaml'), 'utf8').includes('SessionSweeper'))
}

// 2. A fake Ollama: one bad answer to repair, one that invents a number, and the names.
const seen = []
const server = createServer(async (req, res) => {
  let body = ''
  for await (const c of req) body += c
  const send = (data, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(data))
  }
  if (req.url === '/api/tags') return send({ models: [{ name: 'buyuk:cloud' }, { name: 'qwen3:4b' }] })
  const q = JSON.parse(body)
  seen.push(q)
  const reply = (content) =>
    send({ message: { content: JSON.stringify(content) }, prompt_eval_count: 300, eval_count: 120 })
  if (q.format.properties.names)
    return reply({
      names: internal.map((from, i) => ({
        from,
        to: ['Temizleyici', 'oturumlar', 'oturum-onbellek'][i],
      })),
    })
  const user = q.messages[1].content
  const title = JSON.parse(user.split('\n')[1].slice('Bölüm: '.length))
  const good = {
    narration:
      title +
      ' adımında acele etmiyoruz. Araç önce ne yapacağını gösteriyor, biz de iki depodaki sayıları yan yana okuyoruz. Böylece yanlış bir silme işlemi daha başlamadan durduruluyor ve ekip ne olacağını görüyor.',
    parts: [
      { item: 'terminal', label: 'Temizlik aracı' },
      { item: 'data', label: 'Oturum tablosu' },
      { item: 'redis', label: 'Oturum önbelleği' },
    ],
    flow: [
      { from: 1, to: 2, text: 'say' },
      { from: 1, to: 3, text: '' },
    ],
  }
  if (title === 'Sayıları karşılaştır' && q.messages.length === 2)
    return reply({ ...good, flow: [{ from: 1, to: 9, text: '' }] })
  if (title === 'Gerçek silme')
    return reply({ ...good, narration: good.narration + ' Bu işlem 45 saniye sürer.' })
  return reply(good)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = 'http://127.0.0.1:' + server.address().port
try {
  const out = join(dir, 'model.yaml')
  const r = await new Promise((done) => {
    // spawnSync would block the fake server in this process.
    import('node:child_process').then(({ spawn }) => {
      const p = spawn(
        process.execPath,
        [
          '--experimental-strip-types',
          '--no-warnings',
          'scripts/draft.mjs',
          doc,
          '--out',
          out,
          '--ollama',
          base,
        ],
        { env: { ...process.env, HOME: home } },
      )
      let stdout = ''
      let stderr = ''
      p.stdout.on('data', (d) => (stdout += d))
      p.stderr.on('data', (d) => (stderr += d))
      p.on('close', (status) => done({ status, stdout, stderr }))
    })
  })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stdout, /Model: qwen3:4b/)
  assert.match(r.stdout, /Sayıları karşılaştır · \d+ token · [\d.]+ sn · düzeltildi/)
  assert.match(
    r.stdout,
    /Gerçek silme · .*belgeden \(narration belgede olmayan bir sayı içeriyor: 45\)/,
  )
  assert.match(r.stdout, /user_sessions_v2 → oturumlar/)
  const { text, project } = opened(out)
  for (const n of internal) assert.ok(!text.includes(n))
  // Model narration and parts where they passed; the document's facts stay on screen either way.
  assert.match(project.scenes[1].notes, /adımında acele etmiyoruz/)
  assert.ok(project.scenes[1].diagram.nodes.some((n) => n.label === 'Oturum önbelleği'))
  assert.ok(!project.scenes[3].notes.includes('45'))
  assert.ok(project.scenes[1].marks.some((m) => m.type === 'term' && m.text.includes('oturumlar')))
  assert.deepEqual(audit(project.scenes), [])
  // Every request: local model, fixed seed, temperature 0, schema, no cloud model.
  for (const q of seen) {
    assert.equal(q.model, 'qwen3:4b')
    assert.equal(q.options.temperature, 0)
    assert.equal(q.options.seed, 7)
    assert.ok(q.format)
    // Sections go out already anonymized; only the names request (local) carries the originals.
    if (!q.format.properties.names)
      assert.ok(!JSON.stringify(q).includes('user_sessions_v2'), 'iç ad bölüm isteğinde')
  }
  // 3. A second run reads the sections from the cache.
  const before = seen.length
  const again = await new Promise((done) => {
    import('node:child_process').then(({ spawn }) => {
      const p = spawn(
        process.execPath,
        [
          '--experimental-strip-types',
          '--no-warnings',
          'scripts/draft.mjs',
          doc,
          '--out',
          out,
          '--ollama',
          base,
        ],
        { env: { ...process.env, HOME: home } },
      )
      let stdout = ''
      p.stdout.on('data', (d) => (stdout += d))
      p.on('close', (status) => done({ status, stdout }))
    })
  })
  assert.equal(again.status, 0)
  assert.equal((again.stdout.match(/önbellekten/g) ?? []).length >= 2, true, again.stdout)
  // Only the names request, the section that failed and its repair go out again.
  assert.ok(seen.length - before <= 3, 'önbellek kullanılmadı: ' + (seen.length - before))
} finally {
  server.close()
}

// 4. Only this computer: another address is refused and the draft is made without a model.
{
  const r = run(doc, '--out', join(dir, 'far.yaml'), '--ollama', 'http://example.com:11434')
  assert.equal(r.status, 0)
  assert.match(r.stdout, /bu bilgisayar olmalı/)
  assert.ok(existsSync(join(dir, 'far.yaml')))
}
// 5. A document without headings says what to add.
{
  writeFileSync(join(dir, 'bos.md'), 'Sadece bir paragraf.')
  const r = run(join(dir, 'bos.md'), '--no-model')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /başlıklar/)
}
console.log('draft: 5 senaryo geçti')
