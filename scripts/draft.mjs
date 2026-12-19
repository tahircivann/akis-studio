// A document → a project YAML, and with --render a video, on this computer. Without a model the
// draft is built from the document's own structure; with a local Ollama model each section gets
// spoken narration and a better choice of parts on screen. Internal names are swapped for generic
// ones before anything else reads the document, and the result is checked for them again.
//
// Usage: npm run draft -- <belge.md> [seçenekler]
import { parseArgs } from 'node:util'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  anonymize,
  draftFromOutline,
  findNames,
  genericNames,
  parseDoc,
  report,
  toDraftYaml,
} from '../src/outline.ts'
import { improveSection, installed, ollama, pickModel, suggestNames } from '../src/local.ts'
import { fromYaml } from '../src/yaml.ts'
import { checkProject } from '../src/model.ts'
import { audit } from '../src/readability.ts'

const usage = `Kullanım: npm run draft -- <belge.md> [seçenekler]

  --out <dosya>        Taslak YAML (varsayılan: belgenin yanında, .yaml)
  --model <ad>         Yerel Ollama modeli; auto kurulu olanlardan seçer (varsayılan)
  --no-model           Modelsiz taslak: yalnız belgenin yapısı
  --keep <a,b>         Değiştirilmeyecek adlar (genel terimler)
  --block <dosya>      Geçmemesi gereken başka adlar, her satıra bir ad
  --fresh              Önbelleği kullanma, bölümleri yeniden yazdır
  --render             Taslağı hemen videoya çevir (npm run render)
  --ollama <adres>     Varsayılan ${ollama}, yalnız bu bilgisayar`

let args
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      model: { type: 'string', default: 'auto' },
      'no-model': { type: 'boolean', default: false },
      keep: { type: 'string', default: '' },
      block: { type: 'string' },
      fresh: { type: 'boolean', default: false },
      render: { type: 'boolean', default: false },
      ollama: { type: 'string', default: ollama },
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
if (!['.md', '.markdown', '.txt'].includes(extname(input).toLowerCase()))
  stop('Girdi .md, .markdown ya da .txt olmalı.')
const out = resolve(o.out ?? join(dirname(input), basename(input, extname(input)) + '.yaml'))
const extra = o.block ? readFileSync(resolve(o.block), 'utf8') : ''
const md = readFileSync(input, 'utf8')
const t0 = performance.now()

// 1. Model: the one named, or the best one installed. No Ollama means a plain draft.
let model = null
if (!o['no-model'] && o.model !== 'none') {
  try {
    const names = await installed(o.ollama)
    model = pickModel(names, o.model)
    if (!model)
      console.log(
        o.model === 'auto'
          ? 'Kurulu yerel model yok · modelsiz taslak. Öneri: ollama pull qwen3:4b'
          : o.model + ' kurulu değil · kurulu olanlar: ' + (names.join(', ') || 'yok'),
      )
  } catch (e) {
    console.log(
      (/127\.0\.0\.1|bu bilgisayar/.test(e.message) ? e.message : 'Ollama çalışmıyor') +
        ' · modelsiz taslak',
    )
  }
}
const ask = model ? { model, base: o.ollama, extra } : null

// 2. Internal names → generic ones, before anything reads the document.
const keep = o.keep
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
const found = findNames(md, keep).map((n) => n.name)
let names = genericNames(found)
if (ask && found.length) names = await suggestNames(found, names, ask)
if (names.size) {
  console.log('Özel olabilecek adlar değiştirildi (yalnız burada görünür, dosyaya yazılmaz):')
  for (const [from, to] of names) console.log('  ' + from + ' → ' + to)
  console.log('  Genel bir terimse --keep ile koru.')
}
const outline = parseDoc(anonymize(md, names))
if (!outline.sections.length) stop('Belgede bölüm bulunamadı: başlıklar (## Başlık) ekle.', 1)

// 3. Each section, one small request at a time. Answers are cached by content.
const cacheFile = join(homedir(), '.cache', 'akis', 'taslak.json')
let store = {}
try {
  if (!o.fresh) store = JSON.parse(readFileSync(cacheFile, 'utf8'))
} catch {}
const cache = {
  get: (k) => store[k],
  set: (k, v) => {
    store[k] = v
  },
}
const looks = []
const total = { input: 0, output: 0, cached: 0, repaired: 0, failed: 0 }
if (ask) {
  console.log('Model: ' + model + ' · ' + outline.sections.length + ' bölüm')
  for (const [i, s] of outline.sections.slice(0, 12).entries()) {
    const head = '  ' + (i + 1) + '/' + outline.sections.length + ' ' + s.title
    try {
      const r = await improveSection(outline.title, s, { ...ask, cache })
      looks[i] = r.look ?? undefined
      total.input += r.usage.input
      total.output += r.usage.output
      if (r.usage.cached) total.cached++
      if (r.usage.repaired && r.look) total.repaired++
      if (!r.look) total.failed++
      console.log(
        head +
          ' · ' +
          (r.usage.cached
            ? 'önbellekten'
            : r.usage.input + r.usage.output + ' token · ' + (r.usage.ms / 1000).toFixed(1) + ' sn') +
          (r.look ? (r.usage.repaired ? ' · düzeltildi' : '') : ' · belgeden (' + r.issues[0] + ')'),
      )
    } catch (e) {
      total.failed++
      console.log(head + ' · belgeden (' + e.message + ')')
    }
  }
  mkdirSync(dirname(cacheFile), { recursive: true })
  writeFileSync(cacheFile, JSON.stringify(store))
}

// 4. The draft, written only if it opens in the studio and passes the privacy check.
const draft = draftFromOutline(outline, looks)
const yaml = toDraftYaml(
  draft,
  '# Belgeden taslak: ' +
    basename(input) +
    (model ? ' · anlatım: ' + model : ' · modelsiz') +
    '\n# Stüdyoda YAML panelinden aç ya da: npm run render -- ' +
    basename(out) +
    '\n',
)
const parsed = fromYaml(yaml)
if (!parsed.ok) {
  for (const i of parsed.issues) console.error('  satır ' + i.line + ' · ' + i.text)
  stop('Taslak geçersiz çıktı; bu bir hata, lütfen bildir.', 1)
}
const blocked = [...names.keys(), ...extra.split(/[,\n]/)].filter((s) => s.trim()).join('\n')
const privacy = checkProject(parsed.project, blocked)
if (privacy) stop('Gizlilik: ' + privacy + ' · taslak yazılmadı.', 1)
writeFileSync(out, yaml)
const findings = audit(parsed.project.scenes)
const r = report(outline, draft)
const min = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0')
console.log(
  [
    '',
    'Taslak: ' + out,
    '  ' +
      [
        r.sections + ' bölüm',
        r.commands + ' komut',
        r.steps + ' adım',
        r.warnings + ' uyarı',
        draft.cards.length + ' kart',
      ].join(' · '),
    '  Süre ' +
      min(r.seconds) +
      (r.pace === 'short'
        ? ' · hedef 3:00-5:00 için kısa: anlatımı genişlet' +
          (model ? '' : ' ya da bir yerel modelle dene')
        : r.pace === 'long'
          ? ' · hedef 3:00-5:00 için uzun: bölümleri böl'
          : ' · hedef aralıkta'),
    r.code ? '  ' + r.code + ' kod bloğu atlandı: kod sahnesini stüdyoda ekle' : '',
    model
      ? '  Model: ' +
        (total.input + total.output) +
        ' token · ' +
        total.cached +
        ' önbellekten · ' +
        total.repaired +
        ' düzeltildi · ' +
        total.failed +
        ' belgeden'
      : '',
    '  Okunurluk: ' +
      (findings.length
        ? findings.length +
          ' bulgu · ' +
          findings
            .slice(0, 3)
            .map((f) => 'sahne ' + (f.index + 1) + ' ' + f.text)
            .join(' | ')
        : 'temiz') +
      ' · gizlilik: temiz · ' +
      ((performance.now() - t0) / 1000).toFixed(1) +
      ' sn',
  ]
    .filter(Boolean)
    .join('\n'),
)

// 5. Straight on to the video. The swapped names are blocked there too.
if (o.render) {
  const list = join(tmpdir(), 'akis-block-' + process.pid + '.txt')
  writeFileSync(list, blocked)
  const here = dirname(fileURLToPath(import.meta.url))
  const run = spawnSync(process.execPath, [join(here, 'render.mjs'), out, '--block', list], {
    stdio: 'inherit',
  })
  rmSync(list, { force: true })
  process.exit(run.status ?? 1)
}
