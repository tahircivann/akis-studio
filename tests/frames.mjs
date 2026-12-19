// Visual check of every scene type in both aspect ratios and both channel styles.
// Renders frames through the real renderer, compares a coarse grayscale fingerprint
// with tests/frames.json and writes contact sheets to test-output/ for a human look.
// Usage: node tests/frames.mjs [--update]
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const update = process.argv.includes('--update')
mkdirSync('test-output', { recursive: true })
const server = await createServer({ server: { port: 4368, host: '127.0.0.1' }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log(e.message))
  await page.goto('http://127.0.0.1:4368/index.html')
  const result = await page.evaluate(async () => {
    await Promise.all([
      document.fonts.load('700 45px Manrope', 'İĞÜŞÖÇ'),
      document.fonts.load('600 33px Inter', 'İĞÜŞÖÇ'),
      document.fonts.load('500 36px Mono'),
    ])
    const { makeRenderer } = await import('/src/render.ts')
    const { kinds } = await import('/src/model.ts')
    const { themeIds } = await import('/src/theme.ts')
    const { emptyCode } = await import('/src/code.ts')
    const scenes = kinds.map((kind) => ({
      id: kind,
      kind,
      seconds: 10,
      notes: '',
      title:
        kind === 'text' ? 'Bir tık, iki sipariş: ığüşöç İĞÜŞÖÇ?' : 'Yeniden deneme · ığüşöç İĞÜŞÖÇ',
      cues: [{ from: 0, to: 10, text: 'Türkçe altyazı: çağrı, işlem, öğe, şüphe ve ılık değerler.' }],
    }))
    scenes.push({
      id: 'code',
      kind: 'flow',
      seconds: 10,
      notes: '',
      title: 'Sonradan eklenen kod',
      cues: [{ from: 0, to: 10, text: 'Anahtar hem başlıkta hem sunucuda.' }],
      code: {
        ...emptyCode(),
        text: "const key = crypto.randomUUID()\nawait fetch('/api/orders', {\n  headers: { 'Idempotency-Key': key },\n})",
        links: [{ id: 'l', line: 2, node: 1, t: 0, text: "  headers: { 'Idempotency-Key': key }," }],
      },
    })
    // Every node part, with a slow and a failed node (S22).
    const { sample, rush, zones } = await import('/src/diagram.ts')
    // Groups, edge labels and the terminal, file and cloud parts (S32).
    scenes.push({
      id: 'zones',
      kind: 'flow',
      seconds: 10,
      notes: '',
      title: 'İki depodan silme · alanlar',
      diagram: zones(),
    })
    // 1000 requests with failures and jittered retries, drawn sampled (S23).
    scenes.push({
      id: 'traffic',
      kind: 'flow',
      seconds: 10,
      notes: '',
      title: '1000 istek aynı anda',
      diagram: rush(),
    })
    scenes.push({
      id: 'parts',
      kind: 'flow',
      seconds: 10,
      notes: '',
      title: 'Arka plan işi · tüm parçalar',
      diagram: sample(),
    })
    // General narrator events at 2.5 s: focus, a send in flight, a note, a counter, a state (S33).
    scenes.push({
      id: 'events',
      kind: 'flow',
      seconds: 10,
      notes: '',
      title: 'Adım adım · olaylar',
      diagram: zones(),
      marks: [
        { id: 'f', type: 'focus', t: 0.5, node: 'tool' },
        { id: 'c', type: 'count', t: 1, text: 'Silinecek satır', value: 1240 },
        { id: 'st', type: 'state', t: 1, node: 'warehouse', state: 'ok' },
        { id: 'n', type: 'note', t: 1.5, node: 'tool', text: 'Önce kuru çalıştır' },
        { id: 's', type: 'send', t: 2, from: 'manifest', to: 'tool', text: 'manifest' },
      ],
    })
    // Lists and a transaction: four tables one by one, then a rolled-back transaction (S34).
    const { ledger } = await import('/src/diagram.ts')
    const { ledgerMarks } = await import('/src/marks.ts')
    scenes.push({
      id: 'ledger',
      kind: 'flow',
      seconds: 10,
      notes: '',
      title: 'İki depoda silme · üçüncü adımda hata',
      diagram: ledger(),
      marks: ledgerMarks(),
    })
    // Camera direction: a close-up on one node, fully in by 2.5 s (S26).
    scenes.push({
      id: 'camera',
      kind: 'flow',
      seconds: 10,
      notes: '',
      title: 'Kamera · silme aracına yaklaş',
      diagram: zones(),
      marks: [
        { id: 'f', type: 'focus', t: 0.5, node: 'tool' },
        { id: 'k', type: 'camera', t: 0.5, node: 'tool', zoom: 1.8 },
        { id: 'n', type: 'note', t: 1, node: 'tool', text: 'Önce kuru çalıştır' },
      ],
    })
    // A terminal beside the diagram, and notes of each tone on a node and on an edge (S36).
    scenes.push({
      id: 'terminal',
      kind: 'flow',
      seconds: 10,
      notes: '',
      title: 'Terminal · önce say, sonra onayla',
      diagram: zones(),
      marks: [
        { id: 't1', type: 'term', t: 0.2, line: 'cmd', text: 'temizle --kuru --manifest sayim.json' },
        { id: 't2', type: 'term', t: 0.9, line: 'out', text: 'Analitik depo · 1.240 satır silinecek' },
        { id: 't3', type: 'term', t: 1.0, line: 'out', text: 'Veritabanı · 860 satır silinecek' },
        { id: 't4', type: 'term', t: 1.4, line: 'ask', text: 'Ortam adını yaz:', reply: 'uretim' },
        { id: 't5', type: 'term', t: 2.2, line: 'exit', value: 0 },
        {
          id: 'n1',
          type: 'note',
          t: 0.5,
          from: 'tool',
          to: 'iam',
          text: 'Kimlik süresi dolarsa araç durur',
          tone: 'warn',
        },
        {
          id: 'n2',
          type: 'note',
          t: 0.5,
          node: 'warehouse',
          text: 'Silinenler geri gelmez',
          tone: 'danger',
        },
      ],
    })
    const sheets = {},
      prints = {}
    for (const look of themeIds)
      for (const vertical of [false, true]) {
        const w = vertical ? 450 : 800,
          h = vertical ? 800 : 450
        const cols = vertical ? 9 : 6
        const sheet = document.createElement('canvas')
        sheet.width = cols * w
        sheet.height = Math.ceil(scenes.length / cols) * h
        const sc = sheet.getContext('2d')
        scenes.forEach((s, i) => {
          const canvas = document.createElement('canvas')
          canvas.width = vertical ? 900 : 1600
          canvas.height = vertical ? 1600 : 900
          makeRenderer(canvas)({ ...s, look }, i, 2.5)
          sc.drawImage(canvas, (i % cols) * w, Math.floor(i / cols) * h, w, h)
          // 16 x 9 (or 9 x 16) grayscale fingerprint, tolerant to font hinting.
          const small = document.createElement('canvas')
          small.width = vertical ? 9 : 16
          small.height = vertical ? 16 : 9
          const x = small.getContext('2d')
          x.drawImage(canvas, 0, 0, small.width, small.height)
          const d = x.getImageData(0, 0, small.width, small.height).data
          const gray = []
          for (let k = 0; k < d.length; k += 4) gray.push(Math.round((d[k] + d[k + 1] + d[k + 2]) / 3))
          prints[look + '/' + (vertical ? '9x16' : '16x9') + '/' + s.id] = gray
        })
        sheets[look + '-' + (vertical ? '9x16' : '16x9')] = sheet.toDataURL('image/png')
      }
    return { sheets, prints }
  })
  for (const [name, url] of Object.entries(result.sheets))
    writeFileSync('test-output/frames-' + name + '.png', Buffer.from(url.split(',')[1], 'base64'))
  const file = 'tests/frames.json'
  const count = Object.keys(result.prints).length
  if (update || !existsSync(file)) {
    writeFileSync(file, JSON.stringify(result.prints) + '\n')
    console.log('Baseline written · ' + count + ' frames')
  } else {
    const base = JSON.parse(readFileSync(file, 'utf8'))
    const failed = []
    for (const [key, gray] of Object.entries(result.prints)) {
      const old = base[key]
      if (!old) failed.push(key + ' · baseline missing')
      else {
        const diff = gray.reduce((t, v, i) => t + Math.abs(v - old[i]), 0) / gray.length
        if (diff > 6) failed.push(key + ' · mean difference ' + diff.toFixed(1))
      }
    }
    if (failed.length) throw Error('Frames changed:\n' + failed.join('\n'))
    console.log('Frames match · ' + count)
  }
} finally {
  await browser.close()
  await server.close()
}
