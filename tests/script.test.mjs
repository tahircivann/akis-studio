import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  sentences,
  pieces,
  captionPieces,
  cuesFromText,
  speechSpans,
  suggestSeconds,
  scaleMarks,
  sentenceAt,
} from '../src/script.ts'
import { lines } from '../src/render.ts'
import { fromYaml, toYaml } from '../src/yaml.ts'
import { diagramBox } from '../src/render.ts'

test('Cümleler: kısaltma ve ondalık sayı cümleyi bölmez', () => {
  assert.deepEqual(sentences('Sürüm 2.5 çıktı. Örn. bu adım zorunlu! Bitti mi? Evet…  '), [
    'Sürüm 2.5 çıktı.',
    'Örn. bu adım zorunlu!',
    'Bitti mi?',
    'Evet…',
  ])
  assert.deepEqual(sentences('  '), [])
})

test('Altyazı parçaları telefonda iki satıra sığar, dengeli ve virgülde bölünür', () => {
  const s =
    'Bu belge, 90 günden eski oturum kayıtlarını hem veritabanından hem önbellekten silmeyi anlatır.'
  const p = pieces(s)
  assert.equal(p.length, 2)
  assert.equal(p.join(' '), s)
  for (const x of p) assert.ok(lines(x, 33).length <= 2, x)
  // No lone fragment such as "Bu belge,".
  assert.ok(Math.min(...p.map((x) => x.length)) > 30)
  const long = 'Bir iki üç dört beş altı yedi sekiz dokuz on. '.repeat(4).trim()
  for (const x of captionPieces(long)) assert.ok(lines(x.text, 33).length <= 2)
  assert.deepEqual(pieces('Kısa cümle.'), ['Kısa cümle.'])
})

test('Kayıt yokken altyazılar sahneye okuma hızıyla yayılır, sırayla ve boşluksuz', () => {
  const c = cuesFromText('Birinci cümle burada. İkinci cümle biraz daha uzun bir cümle.', 8)
  assert.equal(c.length, 2)
  assert.ok(c[0].from >= 0 && c.at(-1).to <= 8)
  assert.equal(c[0].to, c[1].from)
  assert.ok(c[1].to - c[1].from > c[0].to - c[0].from)
  assert.deepEqual(cuesFromText('', 8), [])
})

test('Kayıt varsa cümle sınırları sesteki duraklamalara oturur', () => {
  const ticks = []
  for (let k = 3; k < 30; k++) ticks.push(k) // 0.3–3.0 sn konuşma
  ticks.push(38) // tek bir tık (kısa, atılır)
  for (let k = 45; k < 80; k++) ticks.push(k) // 4.5–8.0 sn
  const spans = speechSpans(ticks)
  assert.deepEqual(spans, [
    { from: 0.3, to: 3 },
    { from: 4.5, to: 8 },
  ])
  const c = cuesFromText('Önce sayıyoruz. Sonra iki deponun sonucunu karşılaştırıyoruz.', 9, spans)
  assert.equal(c.length, 2)
  assert.equal(c[0].from, 0.3)
  assert.equal(c[1].from, 4.5)
  assert.equal(c[1].to, 8)
  // A long pause ends the first caption instead of keeping it up.
  assert.ok(c[0].to <= 3.1)
})

test('Süre önerisi ve olayların ölçeklenmesi', () => {
  const text = 'söz '.repeat(65)
  assert.equal(suggestSeconds(text, 130), 31)
  assert.equal(suggestSeconds('kısa', 130), 3)
  const m = scaleMarks(
    [
      { id: 'a', t: 1, type: 'focus', node: 'x' },
      { id: 'b', t: 9.9, type: 'focus' },
    ],
    10,
    20,
  )
  assert.deepEqual(
    m.map((x) => x.t),
    [2, 19.8],
  )
  assert.equal(scaleMarks(undefined, 10, 20), undefined)
})

test('Okuma ekranı konuşma hızına göre ilerler', () => {
  const list = ['bir iki üç dört beş altı yedi sekiz dokuz on.', 'on bir on iki.', 'son.']
  assert.equal(sentenceAt(list, 0, 120), 0)
  assert.equal(sentenceAt(list, 5.5, 120), 1)
  assert.equal(sentenceAt(list, 99, 120), 2)
})

test('YAML: say alanı konuşma notudur; ikisi birden yazılamaz', () => {
  const r = fromYaml(
    'name: A\nscenes:\n  - { title: Bir, kind: flow, seconds: 5, say: Merhaba dünya. }\n',
  )
  assert.ok(r.ok)
  assert.equal(r.project.scenes[0].notes, 'Merhaba dünya.')
  assert.match(toYaml(r.project).text, /notes \(ya da say\)/)
  const bad = fromYaml(
    'name: A\nscenes:\n  - { title: Bir, kind: flow, seconds: 5, say: a, notes: b }\n',
  )
  assert.ok(!bad.ok)
  assert.match(bad.issues[0].text, /say ve notes/)
})

test('9:16 diyagram kutusu altyazının üstünde kalır', () => {
  assert.deepEqual(diagramBox(true), [225, 790, 0.5])
  const [, y, k] = diagramBox(true, 1396)
  assert.ok(y + 1260 * k <= 1396 - 10)
  assert.deepEqual(diagramBox(false, 500), [770, 150, 0.52])
})

test('S43: 9:16 panel sahnesinde diyagram tüm genişliği kullanır ve karede kalır', async () => {
  const { rush, sample, positions } = await import('../src/diagram.ts')
  for (const d of [rush(), sample()]) {
    const [x, y, k] = diagramBox(true, 1396, d)
    assert.ok(k > 0.5, 'eski 0,5 ölçeğinden büyük: ' + k)
    assert.ok(x >= 0 && x + 900 * k <= 900, 'genişlik karede')
    const at = positions(d, true)
    const top = Math.min(...at.map((p) => p.y - 300 * p.scale))
    assert.ok(y + top * k >= 790, 'panelin altında')
    const bottom = Math.max(...at.map((p) => p.y + 150 * p.scale + 40))
    assert.ok(y + bottom * k <= 1396, 'etiketler altyazının üstünde')
  }
  assert.deepEqual(diagramBox(false, 500, rush()), [770, 150, 0.52], '16:9 değişmez')
})

test('S43: türetilmiş 9:16 düzeninde durum şeridi ilk düğümün üstüne binmez', async () => {
  const { positions } = await import('../src/diagram.ts')
  const node = (id, x) => ({ id, item: 'rack', hue: 'blue', x, y: 450, scale: 0.5, label: id })
  const d = {
    v: 1,
    nodes: [node('a', 220), node('b', 610), node('c', 1000), node('d', 1390)],
    edges: [],
  }
  const plain = positions(d, true, false)
  const shown = positions(d, true, true)
  assert.ok(Math.min(...shown.map((p) => p.y - 300 * p.scale)) >= 320, 'şeridin (≈305) altında')
  assert.equal(shown[3].y, plain[3].y, 'en alttaki yerinde')
})
