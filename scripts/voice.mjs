// The narration of a project, read in the channel owner's own cloned voice by Voicebox on this
// computer (S47). Every sentence is spoken on its own and the pieces are joined with even
// pauses, so captions and animations follow the speech exactly. The result is a folder with a
// new project YAML and its recordings, ready for `npm run render`.
//
// Usage: npm run voice -- <proje.yaml> [seçenekler]
import { parseArgs } from 'node:util'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fromYaml, toYaml, mimeOf } from '../src/yaml.ts'
import { checkProject } from '../src/model.ts'
import { sentences } from '../src/script.ts'
import { joinWav, readWav, trimSilence, voiced } from '../src/voice.ts'
import { languageNote, pickVoice, speak, voicebox, voices } from '../src/voicebox.ts'

const usage = `Kullanım: npm run voice -- <proje.yaml> [seçenekler]

  --voice <ad>         Voicebox ses profili (tek profil varsa o seçilir)
  --model <motor>      Voicebox motoru, ör. chatterbox (varsayılan: profilin motoru)
  --out <klasör>       Çıktı klasörü (varsayılan: projenin yanında <ad>-sesli)
  --scene <n|a-b|a,b>  Yalnızca bu sahneleri seslendir
  --fresh              Önbelleği kullanma, bütün cümleleri yeniden üret
  --render             Ardından videoları üret (npm run render)
  --voicebox <adres>   Varsayılan ${voicebox}, yalnız bu bilgisayar`

let args
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      voice: { type: 'string', default: '' },
      model: { type: 'string', default: '' },
      out: { type: 'string' },
      scene: { type: 'string' },
      fresh: { type: 'boolean', default: false },
      render: { type: 'boolean', default: false },
      voicebox: { type: 'string', default: voicebox },
      help: { type: 'boolean', short: 'h', default: false },
    },
  })
} catch (e) {
  console.error(e.message + '\n\n' + usage)
  process.exit(2)
}
const { values: o, positionals } = args
if (o.help || positionals.length !== 1) {
  console.log(usage)
  process.exit(o.help ? 0 : 2)
}
const stop = (text, code = 2) => {
  console.error(text)
  process.exit(code)
}
const input = resolve(positionals[0])
if (!existsSync(input)) stop('Dosya bulunamadı: ' + input)
if (!['.yaml', '.yml'].includes(extname(input).toLowerCase())) stop('Girdi .yaml ya da .yml olmalı.')
const only =
  o.scene === undefined
    ? null
    : o.scene.split(',').flatMap((part) => {
        const [a, b = a] = part.trim().split('-').map(Number)
        if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < a) return [NaN]
        return Array.from({ length: b - a + 1 }, (_, k) => a + k)
      })
if (only?.some((n) => !Number.isInteger(n)))
  stop('--scene bir sahne numarası (3), aralık (4-6) ya da liste (1,4,5) olmalı.')
const base = basename(input, extname(input))
const out = resolve(o.out ?? join(dirname(input), base + '-sesli'))

// 1. The project, with the recordings that already sit next to it.
const text = readFileSync(input, 'utf8')
const media = new Map()
for (const name of readdirSync(dirname(input)))
  if (/^(?:ses|demo)-\d+\.[a-z0-9]+$/.test(name))
    media.set(
      name,
      new Blob([readFileSync(join(dirname(input), name))], {
        type: name.startsWith('demo-') ? 'video/webm' : mimeOf(name),
      }),
    )
const read = fromYaml(text, media)
if (!read.ok)
  stop('Proje okunamadı:\n  ' + read.issues.map((i) => i.line + '. satır · ' + i.text).join('\n  '), 1)
const project = read.project
if (only?.some((n) => n > project.scenes.length))
  stop('Projede ' + project.scenes.length + ' sahne var.', 1)

// 2. The voice.
let list
try {
  list = await voices(o.voicebox)
} catch (e) {
  stop(e.message, 1)
}
const voice = pickVoice(list, o.voice)
if (typeof voice === 'string') stop(voice, 1)
const note = languageNote(voice)
if (note) console.warn('Uyarı · ' + note)
console.log('Ses · ' + voice.name + (voice.engine ? ' · ' + (o.model || voice.engine) : ''))

// 3. Sentence by sentence; a sentence already spoken in this voice comes from the cache.
const cacheDir = join(homedir(), '.cache', 'akis', 'ses')
mkdirSync(cacheDir, { recursive: true })
const total = { scenes: 0, sentences: 0, cached: 0, kept: 0, seconds: 0 }
const started = Date.now()
for (const [i, s] of project.scenes.entries()) {
  if (only && !only.includes(i + 1)) continue
  if (s.voice) {
    total.kept++
    continue
  }
  const lines = sentences(s.notes ?? '')
  if (!lines.length) continue
  const parts = []
  let fresh = 0
  for (const line of lines) {
    const key = createHash('sha256')
      .update([voice.id, o.model, line].join('\u0000'))
      .digest('hex')
      .slice(0, 32)
    const file = join(cacheDir, key + '.wav')
    let bytes
    if (!o.fresh && existsSync(file)) {
      bytes = new Uint8Array(readFileSync(file))
      total.cached++
    } else {
      try {
        bytes = await speak(line, voice.id, { model: o.model, base: o.voicebox })
      } catch (e) {
        stop('Sahne ' + (i + 1) + ' · "' + line.slice(0, 60) + '" · ' + e.message, 1)
      }
      writeFileSync(file, bytes)
      fresh++
    }
    try {
      parts.push(trimSilence(readWav(bytes)))
    } catch (e) {
      stop('Sahne ' + (i + 1) + " · Voicebox'tan gelen ses okunamadı: " + e.message, 1)
    }
  }
  const { wav, lengths } = joinWav(parts)
  Object.assign(s, voiced(s, lengths, new Blob([wav], { type: 'audio/wav' })))
  total.scenes++
  total.sentences += lines.length
  console.log(
    'Sahne ' +
      (i + 1) +
      ' · ' +
      lines.length +
      ' cümle' +
      (fresh ? ' · ' + fresh + ' yeni' : '') +
      ' · ' +
      s.seconds +
      ' sn',
  )
}
total.seconds = project.scenes.reduce((n, s) => n + s.seconds, 0)

// 4. A folder with the voiced project and its recordings.
const saved = toYaml(project)
mkdirSync(out, { recursive: true })
const yamlFile = join(out, base + '.yaml')
writeFileSync(
  yamlFile,
  '# ' +
    voice.name +
    " sesiyle Voicebox'ta seslendirildi (npm run voice -- " +
    basename(input) +
    ').\n# Metni değiştirince özgün dosyada yeniden çalıştır: yalnız değişen cümleler yeniden üretilir.\n' +
    saved.text,
)
for (const [name, blob] of saved.media)
  writeFileSync(join(out, name), new Uint8Array(await blob.arrayBuffer()))
const mmss = (n) => Math.floor(n / 60) + ':' + String(Math.round(n % 60)).padStart(2, '0')
console.log(
  total.scenes +
    ' sahne seslendirildi · ' +
    total.sentences +
    ' cümle' +
    (total.cached ? ' (' + total.cached + ' önbellekten)' : '') +
    (total.kept ? ' · ' + total.kept + ' kayıtlı sahne olduğu gibi kaldı' : '') +
    ' · bölüm ' +
    mmss(total.seconds) +
    ' · ' +
    ((Date.now() - started) / 1000).toFixed(1) +
    ' sn',
)
console.log('Yazıldı · ' + yamlFile)
const privacy = checkProject(project, '')
if (privacy) console.error('Gizlilik · ' + privacy)

if (o.render) {
  const here = dirname(fileURLToPath(import.meta.url))
  const run = spawnSync(process.execPath, [join(here, 'render.mjs'), yamlFile], { stdio: 'inherit' })
  process.exit(run.status ?? 1)
}
