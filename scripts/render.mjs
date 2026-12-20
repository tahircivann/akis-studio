// Turns a project into videos and captions from the command line, with the studio's own
// encoder in a headless browser. Nothing leaves the computer: the page talks only to a local
// server on 127.0.0.1 that reads the input and writes the output folder.
//
// Usage: npm run render -- <proje.yaml | proje.akis> [seçenekler]
//   --out <klasör>       Output folder (default: next to the input)
//   --format both|16x9|9x16
//   --height 1080|720
//   --scene <n|a-b|a,b>  Only these scenes (counted from 1), e.g. a Shorts cut
//   --plain              Videos without burned-in captions (SRT and VTT are still written)
//   --webm               WebM (VP9) instead of MP4 (H.264)
//   --sheet              Also write contact sheets (PNG)
//   --block <dosya>      Names that must not appear, one per line
//   --strict             Readability findings fail the run
//   --force              Render even with privacy findings
//   --check              Only check, write nothing
//   --no-say             No captions made from the narration (notes / say)
//   --fit                Scenes without a recording get longer when their narration needs it;
//                        recorded scenes take their recording's length
//   --no-lock            Animations stay where they are instead of following the recording (S45)
//   --no-hook            No cold open even if the project asks for one (S48)
import { parseArgs } from 'node:util'
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
} from 'node:fs'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const usage = `Kullanım: npm run render -- <proje.yaml | proje.akis> [seçenekler]

  --out <klasör>       Çıktı klasörü (varsayılan: girdinin yanı)
  --format both|16x9|9x16
  --height 1080|720
  --scene <n|a-b|a,b>  Yalnızca bu sahneler (1'den başlar), ör. Shorts için 4-6
  --plain              Altyazısı videoya yazılmamış video (SRT ve VTT yine yazılır)
  --webm               MP4 yerine WebM
  --sheet              Kare sayfaları (PNG)
  --block <dosya>      Geçmemesi gereken adlar, her satıra bir ad
  --strict             Okunurluk bulgusu varsa hata ver
  --force              Gizlilik bulgusu olsa da üret
  --check              Yalnızca denetle, dosya yazma
  --no-say             Konuşma metninden (notes / say) altyazı üretme
  --fit                Metni sahneden uzun olan kayıtsız sahneleri uzat; kayıtlı sahne
                       kaydın süresini alır
  --no-lock            Hareketleri kayda kilitleme, yazıldıkları yerde bırak
  --no-hook            Projede hook olsa da soğuk açılış koyma`

let args
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      format: { type: 'string', default: 'both' },
      height: { type: 'string', default: '1080' },
      scene: { type: 'string' },
      plain: { type: 'boolean', default: false },
      webm: { type: 'boolean', default: false },
      sheet: { type: 'boolean', default: false },
      block: { type: 'string' },
      strict: { type: 'boolean', default: false },
      force: { type: 'boolean', default: false },
      check: { type: 'boolean', default: false },
      'no-say': { type: 'boolean', default: false },
      fit: { type: 'boolean', default: false },
      'no-lock': { type: 'boolean', default: false },
      'no-hook': { type: 'boolean', default: false },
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
const input = resolve(positionals[0])
const kind = extname(input).toLowerCase()
const stop = (text, code = 2) => {
  console.error(text)
  process.exit(code)
}
if (!existsSync(input)) stop('Dosya bulunamadı: ' + input)
if (!['.yaml', '.yml', '.akis'].includes(kind)) stop('Girdi .yaml, .yml ya da .akis olmalı.')
if (!['both', '16x9', '9x16'].includes(o.format)) stop('--format both, 16x9 ya da 9x16 olmalı.')
if (!['1080', '720'].includes(o.height)) stop('--height 1080 ya da 720 olmalı.')
// "3", "4-6" or "1,4,5" → scene numbers, in the order given.
const scene =
  o.scene === undefined
    ? null
    : o.scene.split(',').flatMap((part) => {
        const [a, b = a] = part.trim().split('-').map(Number)
        if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < a) return [NaN]
        return Array.from({ length: b - a + 1 }, (_, k) => a + k)
      })
if (scene && (scene.some((n) => !Number.isInteger(n)) || new Set(scene).size !== scene.length))
  stop('--scene bir sahne numarası (3), aralık (4-6) ya da liste (1,4,5) olmalı.')
if (o.block && !existsSync(o.block)) stop('Yasaklı adlar dosyası bulunamadı: ' + o.block)
const block = o.block ? readFileSync(o.block, 'utf8') : ''
const out = resolve(o.out ?? dirname(input))
const base = basename(input, extname(input))
const folder = dirname(input)

// Recordings next to a YAML file, by the names the YAML gives them.
const mediaName = /^(?:ses|demo)-\d+\.[a-z0-9]+$/
// Output names are fixed by this script; anything else is refused.
const outName = (name) =>
  name.startsWith(base + '-') || name.startsWith(base + '.') ? name.slice(base.length) : null
const written = []
const local = {
  name: 'akis-render',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const url = new URL(req.url, 'http://x')
      if (!url.pathname.startsWith('/__akis/')) return next()
      const send = (code, text = '') => res.writeHead(code).end(text)
      const [, , what, raw = ''] = url.pathname.split('/')
      const name = decodeURIComponent(raw)
      if (what === 'input' && req.method === 'GET') {
        res.setHeader('Content-Length', statSync(input).size)
        return createReadStream(input).pipe(res)
      }
      if (what === 'media' && req.method === 'GET') {
        const file = join(folder, name)
        if (!mediaName.test(name) || !existsSync(file)) return send(404)
        return createReadStream(file).pipe(res)
      }
      if (what === 'output' && req.method === 'POST') {
        if (o.check || !outName(name) || /[\\/]/.test(name)) return send(403)
        mkdirSync(out, { recursive: true })
        const file = join(out, name)
        const stream = createWriteStream(file)
        req.pipe(stream)
        stream.on('finish', () => {
          written.push(file)
          send(204)
        })
        stream.on('error', (e) => send(500, e.message))
        return
      }
      send(404)
    })
  },
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(root)
const { createServer } = await import('vite')
const { chromium } = await import('playwright')
const server = await createServer({
  root,
  configFile: join(root, 'vite.config.ts'),
  plugins: [local],
  server: { host: '127.0.0.1', port: 5190, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
let browser
let code = 0
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  // One line per format each time another tenth is done.
  const shown = new Map()
  await page.exposeFunction('akisProgress', (label, value) => {
    const step = Math.min(10, Math.floor(value * 10))
    if (step > (shown.get(label) ?? -1)) {
      shown.set(label, step)
      process.stderr.write(label + ' · %' + step * 10 + '\n')
    }
  })
  await page.goto(server.resolvedUrls.local[0] + 'index.html')
  const r = await page.evaluate(
    async (job) => {
      await Promise.all([
        document.fonts.load('700 45px Manrope', 'İĞÜŞÖÇ'),
        document.fonts.load('800 52px Manrope', 'İĞÜŞÖÇ'),
        document.fonts.load('600 33px Inter', 'İĞÜŞÖÇ'),
        document.fonts.load('500 36px Mono'),
      ])
      const { fromYaml, mimeOf } = await import('/src/yaml.ts')
      const { checkProject, styled, subtitles, duration } = await import('/src/model.ts')
      const { audit } = await import('/src/readability.ts')
      const report = { missing: [], findings: [], files: [] }
      let project
      const raw = await (await fetch('/__akis/input')).blob()
      if (job.yaml) {
        const text = await raw.text()
        let r = fromYaml(text)
        if (!r.ok) return { ...report, issues: r.issues.map((i) => i.line + '. satır · ' + i.text) }
        // Fetch the recordings the YAML names from the folder next to it.
        const media = new Map()
        for (const name of r.missing) {
          const res = await fetch('/__akis/media/' + encodeURIComponent(name))
          if (res.ok)
            media.set(
              name,
              new Blob([await res.arrayBuffer()], {
                type: name.startsWith('demo-') ? 'video/webm' : mimeOf(name),
              }),
            )
        }
        r = fromYaml(text, media)
        if (!r.ok) return { ...report, issues: r.issues.map((i) => i.line + '. satır · ' + i.text) }
        project = r.project
        report.missing = r.missing
      } else {
        const { restore } = await import('/src/storage.ts')
        try {
          project = await restore(new File([raw], job.name))
        } catch (e) {
          return { ...report, issues: String(e.message).split('\n') }
        }
      }
      // Scenes without captions get them from their narration, timed to the recording if any.
      // With --fit a scene without a recording first takes the time its narration needs.
      const { narrationCues, narrationTiming, decode } = await import('/src/media.ts')
      const { lockToSpeech } = await import('/src/voice.ts')
      report.locked = 0
      const { suggestSeconds, scaleMarks } = await import('/src/script.ts')
      const { measuredWpm, defaultWpm } = await import('/src/plan.ts')
      const wpm = measuredWpm(project.scenes) ?? project.plan?.wpm ?? defaultWpm
      report.said = 0
      report.pace = []
      for (const [i, s] of project.scenes.entries()) {
        if (!s.notes.trim() || (job.scene && !job.scene.includes(i + 1))) continue
        const need = suggestSeconds(s.notes, wpm)
        // --fit only lengthens: a shorter scene could cut its animation.
        if (!s.voice && job.fit && need - s.seconds >= 1.5) {
          s.marks = scaleMarks(s.marks, s.seconds, need)
          s.seconds = need
        } else if (!s.voice && need > s.seconds + 1.5)
          report.pace.push('Sahne ' + (i + 1) + ' · metin ~' + need + ' sn, sahne ' + s.seconds + ' sn')
        // S45: a recording named in the file, whose scene never stored its sentence starts:
        // the animations were placed for the text, so they follow the sentences as spoken.
        if (s.voice && job.lock && !s.said) {
          const audio = await decode(s.voice)
          const length = Math.min(600, Math.ceil(audio.duration - (s.trim || 0)))
          const seconds = job.fit ? Math.max(s.seconds, length) : s.seconds
          const now = await narrationTiming({ ...s, seconds })
          const moved = lockToSpeech(s, now.starts, seconds)
          if (moved.marks || moved.diagram || seconds !== s.seconds) report.locked++
          Object.assign(s, moved, { seconds })
          if (s.cues) s.cues = s.cues.filter((c) => c.from < seconds)
        }
        if (job.say && !s.cues?.length) {
          s.cues = await narrationCues(s)
          if (s.cues.length) report.said++
        }
      }
      report.privacy = checkProject(project, job.block)
      let scenes = styled(project, project.scenes)
      if (job.scene !== null) {
        const gone = job.scene.find((n) => n > scenes.length)
        if (gone)
          return {
            ...report,
            issues: ['Projede ' + scenes.length + ' sahne var; ' + gone + '. sahne yok.'],
          }
        scenes = job.scene.map((n) => scenes[n - 1])
      }
      // S48: the cold open goes in front of the scenes being made.
      const { withHook } = await import('/src/hook.ts')
      const hooked = job.hook ? withHook(scenes, project.hook) : scenes
      const opening = hooked[0]?.hook
      report.hook = opening
        ? {
            scene: job.scene ? job.scene[opening.index] : opening.index + 1,
            from: opening.from,
            seconds: hooked[0].seconds,
          }
        : job.hook && project.hook
          ? 'none'
          : null
      report.scenes = scenes.length
      report.seconds = duration(hooked)
      report.findings = audit(scenes).map(
        (f) => 'Sahne ' + (job.scene?.[f.index] ?? f.index + 1) + ' · ' + f.aspect + ' · ' + f.text,
      )
      if (job.check || (report.privacy && !job.force) || (job.strict && report.findings.length))
        return report
      const put = async (name, body) => {
        const res = await fetch('/__akis/output/' + encodeURIComponent(name), { method: 'POST', body })
        if (!res.ok) throw Error(name + ' yazılamadı (' + res.status + ')')
        report.files.push(name)
      }
      const { encode } = await import('/src/media.ts')
      const video = job.plain ? hooked.map((s) => ({ ...s, cues: undefined })) : hooked
      const ext = job.webm ? 'webm' : 'mp4'
      for (const portrait of job.formats) {
        const label = portrait ? '9:16' : '16:9'
        const blob = await encode(
          video,
          job.height,
          !job.webm,
          new AbortController().signal,
          (v) => window.akisProgress(label, v),
          portrait,
        )
        await put(job.base + '-' + (portrait ? '9x16' : '16x9') + '.' + ext, blob)
      }
      if (hooked.some((s) => s.cues?.length)) {
        await put(job.base + '.srt', subtitles(hooked, false))
        await put(job.base + '.vtt', subtitles(hooked, true))
      }
      if (job.sheet) {
        const { makeRenderer } = await import('/src/render.ts')
        // Two moments of every scene in each format.
        for (const portrait of job.formats) {
          const [w, h] = portrait ? [270, 480] : [640, 360]
          const sheet = document.createElement('canvas')
          sheet.width = w * 2 * Math.min(scenes.length, portrait ? 4 : 2)
          sheet.height = h * Math.ceil(scenes.length / (portrait ? 4 : 2))
          const sc = sheet.getContext('2d')
          const per = portrait ? 4 : 2
          scenes.forEach((s, i) => {
            for (const [k, f] of [0.35, 0.75].entries()) {
              const c = document.createElement('canvas')
              c.width = portrait ? 900 : 1600
              c.height = portrait ? 1600 : 900
              makeRenderer(c)(s, job.scene ? job.scene[i] - 1 : i, s.seconds * f)
              sc.drawImage(c, ((i % per) * 2 + k) * w, Math.floor(i / per) * h, w, h)
            }
          })
          const png = await new Promise((done) => sheet.toBlob(done, 'image/png'))
          await put(job.base + '-kareler-' + (portrait ? '9x16' : '16x9') + '.png', png)
        }
      }
      return report
    },
    {
      yaml: kind !== '.akis',
      name: basename(input),
      base,
      block,
      scene,
      plain: o.plain,
      webm: o.webm,
      sheet: o.sheet,
      strict: o.strict,
      force: o.force,
      check: o.check,
      say: !o['no-say'],
      fit: o.fit,
      lock: !o['no-lock'],
      hook: !o['no-hook'],
      height: Number(o.height),
      formats: o.format === 'both' ? [false, true] : [o.format === '9x16'],
    },
  )
  if (r.issues) {
    console.error('Proje okunamadı:\n  ' + r.issues.join('\n  '))
    code = 1
  } else {
    console.log(r.scenes + ' sahne · ' + r.seconds.toLocaleString('tr-TR') + ' sn')
    if (r.missing.length) console.log('Bulunamayan kayıtlar: ' + r.missing.join(', '))
    if (r.said) console.log('Konuşma metninden altyazı · ' + r.said + ' sahne')
    if (r.locked) console.log('Hareketler kayda kilitlendi · ' + r.locked + ' sahne')
    if (r.hook === 'none') console.log('Soğuk açılış · çarpıcı bir an bulunamadı, konmadı')
    else if (r.hook)
      console.log(
        'Soğuk açılış · Sahne ' +
          r.hook.scene +
          ', ' +
          r.hook.from.toLocaleString('tr-TR') +
          '. saniyeden ' +
          r.hook.seconds.toLocaleString('tr-TR') +
          ' sn',
      )
    if (r.pace.length)
      console.log(
        'Metin sahneden uzun (altyazı hızlı akar; --fit ile süreyi uydur):\n  ' + r.pace.join('\n  '),
      )
    if (r.privacy) {
      console.error('Gizlilik · ' + r.privacy + (o.force ? ' (--force ile yine de üretildi)' : ''))
      if (!o.force) code = 1
    }
    if (r.findings.length) {
      console.error('Okunurluk:\n  ' + r.findings.join('\n  '))
      if (o.strict) code = 1
    }
    if (o.format !== '16x9' && r.seconds > 180)
      console.error('Uyarı · Shorts için toplam süre 3 dakikayı geçiyor.')
    for (const f of r.files) console.log('Yazıldı · ' + join(out, f))
    if (!r.files.length && !o.check && code) console.error('Dosya yazılmadı.')
  }
  if (errors.length) {
    console.error('Sayfa hatası: ' + errors.join(' | '))
    code = 1
  }
} catch (e) {
  console.error(e.message)
  code = 1
} finally {
  await browser?.close()
  await server.close()
}
process.exit(code)
