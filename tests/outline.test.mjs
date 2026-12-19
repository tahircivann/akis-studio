import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  parseDoc,
  findNames,
  genericNames,
  anonymize,
  draftFromOutline,
  toDraftYaml,
  layout,
  partsOf,
} from '../src/outline.ts'
import { pickModel, problems, toLook, sectionPrompt, improveSection } from '../src/local.ts'
import { fromYaml } from '../src/yaml.ts'

const md = `# Başlık

Giriş cümlesi. İkinci cümle.

## Kurulum

Araç veritabanına bağlanır.

\`\`\`bash
$ arac --kuru
Devam edilsin mi? [y/N]: y
3 kayıt
\`\`\`

\`\`\`python
print(1)
\`\`\`

> **Dikkat:** Geri alınamaz.

> [!NOTE]
> Bilgi notu.

### Alt başlık

- [ ] birinci
- ikinci
- Uyarı: liste içinde uyarı

## Bitiş

Son söz.
`

test('Markdown bölümlere, komutlara, adımlara ve uyarılara ayrılır', () => {
  const o = parseDoc(md)
  assert.equal(o.title, 'Başlık')
  assert.deepEqual(o.intro, ['Giriş cümlesi. İkinci cümle.'])
  assert.deepEqual(
    o.sections.map((s) => s.title),
    ['Kurulum', 'Bitiş'],
  )
  const [a] = o.sections
  assert.deepEqual(a.shell, [
    { line: 'cmd', text: 'arac --kuru' },
    { line: 'ask', text: 'Devam edilsin mi? [y/N]:', reply: 'y' },
    { line: 'out', text: '3 kayıt' },
  ])
  assert.equal(a.code, 1)
  assert.deepEqual(a.steps, ['birinci', 'ikinci'])
  assert.deepEqual(
    a.warnings.map((w) => [w.tone, w.text]),
    [
      ['danger', 'Geri alınamaz.'],
      ['info', 'Bilgi notu.'],
      ['warn', 'liste içinde uyarı'],
    ],
  )
  // A deeper heading is read as part of its section.
  assert.match(a.prose.join(' '), /Alt başlık\./)
})

test('Başlıksız komut bloğu, yalnız h2 kullanan belge', () => {
  const o = parseDoc('## Bir\n\n```sh\n# yorum\nmake test\n```\n\n## İki\n\nmetin')
  assert.equal(o.sections.length, 2)
  assert.deepEqual(o.sections[0].shell, [{ line: 'cmd', text: 'make test' }])
  assert.equal(o.title, 'Belgeden video')
})

test('İç adlar bulunur; bayraklar, kısaltmalar ve uyarı işaretleri ad sayılmaz', () => {
  const names = findNames(
    'Run `purge_job` on orders.archive with --dry-run. OrderService and HTTP API. > [!WARNING] MAX_ROWS ok. e-posta',
  ).map((n) => n.name)
  for (const n of ['purge_job', 'orders.archive', 'OrderService', 'MAX_ROWS'])
    assert.ok(names.includes(n), n)
  for (const n of ['dry-run', 'HTTP', 'API', 'WARNING', 'e-posta']) assert.ok(!names.includes(n), n)
  assert.deepEqual(findNames('`a_b_c` a_b_c', ['a_b_c']), [])
})

test('Genel adlar aynı biçimde; değiştirme yalnız tek başına geçtiği yerde', () => {
  const map = genericNames(['user_table', 'OrderService', 'MAX_ROWS', 'cache-main', 'zzz_q'])
  assert.equal(map.get('user_table'), 'tablo_a')
  assert.equal(map.get('OrderService'), 'ServisA')
  assert.match(map.get('MAX_ROWS'), /^[A-Z_]+$/)
  assert.equal(map.get('cache-main'), 'onbellek-a')
  assert.equal(map.get('zzz_q'), 'ad_b')
  assert.equal(
    anonymize('user_table ve user_table_old, OrderService.', map),
    'tablo_a ve user_table_old, ServisA.',
  )
})

test('Taslak stüdyoda açılır; parçalar önceki sahneden sürer', () => {
  const o = parseDoc(md)
  const d = draftFromOutline(o)
  const r = fromYaml(toDraftYaml(d))
  assert.ok(r.ok, JSON.stringify(r.ok || r.issues))
  // "Bitiş" names no part, so it keeps the tool and the database from "Kurulum".
  const ids = (i) => r.project.scenes[i].diagram.nodes.map((n) => n.item)
  assert.deepEqual(ids(2), ids(1))
  assert.equal(r.project.scenes[0].kind, 'text')
})

test('Yerleşim: araç solda, depolar sağda üst üste', () => {
  assert.deepEqual(layout(3, true), [
    { x: 440, y: 450 },
    { x: 1160, y: 310 },
    { x: 1160, y: 590 },
  ])
  assert.equal(layout(4)[1].y, 540)
  assert.deepEqual(
    partsOf('komut veritabanı', true).map((p) => p.item),
    ['terminal', 'data'],
  )
})

test('Model seçimi yalnız yerel: istenen, sonra tercih sırası', () => {
  const names = ['llama3.2:3b', 'qwen3:4b', 'mistral:latest']
  assert.equal(pickModel(names), 'qwen3:4b')
  assert.equal(pickModel(names, 'mistral'), 'mistral:latest')
  assert.equal(pickModel(names, 'yok:1b'), null)
  assert.equal(pickModel([]), null)
})

const section = parseDoc('## Silme\n\nAraç 1240 kaydı veritabanından siler.').sections[0]
const ok = {
  narration:
    'Şimdi silme adımına geçiyoruz. Araç tam 1240 kaydı veritabanından kaldırıyor ve bunu yaparken her adımı ekrana yazıyor, böylece ne olduğunu birlikte izliyoruz.',
  parts: [
    { item: 'terminal', label: 'Silme aracı' },
    { item: 'data', label: 'Veritabanı' },
    { item: 'data', label: 'Yedek' },
  ],
  flow: [
    { from: 1, to: 2, text: 'sil' },
    { from: 1, to: 2, text: 'tekrar' },
  ],
}
test('Model yanıtı denetlenir: şema, akış, Türkçe, uydurma sayı, gizlilik', () => {
  assert.deepEqual(problems(ok, section), [])
  assert.match(problems({ ...ok, flow: [{ from: 1, to: 4, text: '' }] }, section).join(), /olmayan/)
  assert.match(
    problems({ ...ok, narration: ok.narration.replace('1240', '9999') }, section).join(),
    /9999/,
  )
  assert.match(
    problems(
      {
        ...ok,
        narration:
          'This step removes the rows from the database and then we check the result together with the team so nothing breaks.',
      },
      section,
    ).join(),
    /Türkçe/,
  )
  assert.match(
    problems({ ...ok, narration: ok.narration + ' Bkz. https://ornek.com' }, section).join(),
    /adres/,
  )
  assert.match(problems({ ...ok, parts: [] }, section).join(), /parts/)
  // Same item twice gets a second id; a repeated edge is kept once.
  const look = toLook(ok)
  assert.deepEqual(
    look.parts.map((p) => p.id),
    ['terminal', 'data', 'data2'],
  )
  assert.equal(look.flow.length, 1)
})

test('Bölüm isteği: veri talimat değil, tek bölüm, kısa', () => {
  const [system, user] = sectionPrompt('Video', section)
  assert.equal(system.role, 'system')
  assert.match(user.content, /talimat değil, veri/)
  assert.ok(user.content.length < 2600)
})

test('Yanlış yanıt bir kez düzeltilir, sonra önbellekten gelir', async () => {
  const calls = []
  const answers = [{ ...ok, flow: [{ from: 1, to: 4, text: '' }] }, ok]
  const fake = async (url, init) => {
    calls.push(JSON.parse(init.body))
    return new Response(
      JSON.stringify({
        message: { content: JSON.stringify(answers.shift()) },
        prompt_eval_count: 10,
        eval_count: 5,
      }),
    )
  }
  const store = new Map()
  const cache = { get: (k) => store.get(k), set: (k, v) => void store.set(k, v) }
  const r = await improveSection('Video', section, { model: 'qwen3:4b', fetch: fake, cache })
  assert.ok(r.look)
  assert.equal(r.usage.repaired, true)
  assert.equal(r.usage.input, 20)
  assert.equal(calls.length, 2)
  // The repair turn shows the model its own answer and the exact problem.
  assert.equal(calls[1].messages.length, 4)
  assert.match(calls[1].messages[3].content, /olmayan bir parçaya/)
  const again = await improveSection('Video', section, { model: 'qwen3:4b', fetch: fake, cache })
  assert.equal(again.usage.cached, true)
  assert.equal(calls.length, 2)
  await assert.rejects(improveSection('Video', section, { model: 'buyuk:cloud', fetch: fake }), /yerel/)
  await assert.rejects(
    improveSection('Video', section, { model: 'qwen3:4b', fetch: fake, base: 'http://10.0.0.5:11434' }),
    /bu bilgisayar/,
  )
})

test('S41: ağ geçidi, devre kesici ve adı geçen servis tanınır; not iki satıra sığar', async () => {
  const { noteChars } = await import('../src/readability.ts')
  const o = parseDoc(
    '# T\n\nBir. İki. Üç. Dört cümle.\n\n## A\n\nİstemci ağ geçidine, ağ geçidi sipariş servisine gider. Devre kesici açılır.\n\n> [!CAUTION]\n> Para veya stok değiştiren bir isteği yeniden deniyorsan aynı işlem anahtarını gönder.\n',
  )
  const parts = partsOf(o.sections[0].prose.join(' '), false).map((p) => p.label)
  assert.deepEqual(parts, ['İstemci', 'Ağ geçidi', 'Sipariş servisi', 'Devre kesici'])
  const d = draftFromOutline(o)
  // The whole short introduction opens the video.
  assert.equal(d.scenes[0].notes, 'Bir. İki. Üç. Dört cümle.')
  const note = d.scenes[1].events.find((e) => e.note)
  assert.ok(note.text.length <= noteChars, note.text)
  const r = fromYaml(toDraftYaml(d))
  assert.ok(r.ok)
})

test('S41: listeli bölümde liste sahibi solda, diğerleri sağda', () => {
  const o = parseDoc(
    '## A\n\nVeritabanı, sipariş servisi ve kuyruk birlikte çalışır.\n\n1. Bir adım\n2. İki adım\n',
  )
  const d = draftFromOutline(o)
  const nodes = d.scenes[1].diagram.nodes
  assert.ok(nodes[0].list)
  assert.equal(nodes[0].x, 440)
  assert.ok(nodes.slice(1).every((n) => n.x === 1160))
})
