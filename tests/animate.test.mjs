import { test } from 'node:test'
import assert from 'node:assert/strict'
import { numbersIn, counting, statesOf, trafficOf, when } from '../src/animate.ts'
import { parseDoc, draftFromOutline, roles } from '../src/outline.ts'
import { fromYaml } from '../src/yaml.ts'
import { toDraftYaml } from '../src/outline.ts'

test('S42: sayılar rakamla ya da Türkçe sözcükle okunur; tek başına "bir" ve "yüzde" sayılmaz', () => {
  const v = (s) => numbersIn(s).map((n) => n.value)
  assert.deepEqual(v('yirmi yedi istek, 1.200 satır ve iki bin beş yüz kayıt'), [27, 1200, 2500])
  assert.deepEqual(v('bir istek yüzde on oranında'), [])
  assert.deepEqual(v('Her katman üç kez dener'), [3])
  assert.equal(numbersIn('üç kez dener')[0].next, 'kez')
})

test('S42: sayaç: büyüyen dizi ya da çarpılan denemeler; sayı yoksa sayaç yok', () => {
  assert.deepEqual(counting('Her katman üç kez denerse tek istek yirmi yedi istek olur.'), {
    label: 'İstek sayısı',
    values: [3, 9, 27],
    phrase: 'üç kez',
  })
  assert.deepEqual(counting('Bağlantılar 10, 100, 1000 bağlantıya çıkar.').values, [10, 100, 1000])
  assert.equal(counting('İki servis ve üç tablo var.'), null)
  assert.equal(counting('Üç kez denenir ama sonuç değişmez.'), null)
})

const parts = [
  { id: 'client', item: 'laptop', label: 'İstemci' },
  { id: 'gw', item: 'load', label: 'Ağ geçidi' },
  { id: 'api', item: 'rack', label: 'Servis' },
  { id: 'db', item: 'data', label: 'Veritabanı' },
]
const at = (p, s) => {
  const hits = roles
    .filter((r) => r[1] === p.item)
    .map((r) =>
      Math.min(...[s.search(r[0]), s.toLocaleLowerCase('tr').search(r[0])].filter((n) => n >= 0)),
    )
    .filter(Number.isFinite)
  return hits.length ? Math.min(...hits) : -1
}

test('S42: durum fiilin yakınındaki parçaya gider; zaman aşımına düşen istek parçayı düşürmez', () => {
  const text =
    'Veritabanı yavaşladığında servis bekler. Ağ geçidi vazgeçer ve hata döner. İstekler zaman aşımına düşer. Yavaşlayan veritabanı toparlanır.'
  const e = statesOf(text, parts, at, text, 20)
  assert.deepEqual(
    e.map((x) => [x.state, x.is]),
    [
      ['db', 'slow'],
      ['gw', 'fail'],
      ['db', 'ok'],
    ],
  )
  assert.ok(e[0].t < e[1].t && e[1].t < e[2].t, 'anlatım sırasıyla')
  assert.ok(e.every((x) => x.t >= 0.8 && x.t <= 19.4))
  const breaker = [{ id: 'cb', item: 'lock', label: 'Devre kesici' }, parts[2]]
  const b = 'Devre kesici açılır ve istekleri reddeder. Servis toparlandıysa devre kapanır.'
  assert.deepEqual(
    statesOf(b, breaker, at, b, 15)
      .filter((x) => x.state === 'cb')
      .map((x) => x.is),
    ['fail', 'ok'],
  )
})

test('S42: kalabalık istek yalnızca zincirde; hata yeri metinden, düzeltme sahnesi yarım hatayla', () => {
  const t = 'Bütün istemciler aynı anda yeniden denerse servis düşer.'
  const a = trafficOf(t, parts, true, t, 12, {}, 'api')
  assert.deepEqual(a.flow.route, ['client', 'gw', 'api', 'db'])
  assert.deepEqual(a.flow.fail, { at: 'api', share: 0.6 })
  assert.equal(a.flow.retry.jitter, 0)
  assert.equal(a.flow.hue, 'red')
  assert.equal(trafficOf(t, parts, false, t, 12), null, 'yıldız yerleşimde akış yok')
  assert.equal(trafficOf('Servis isteği işler.', parts, true, 'x', 12), null)
  const fix = 'Bekleme süresine rastgelelik ekle ki istemciler aynı anda gelmesin.'
  const b = trafficOf(fix, parts, true, fix, 12, { fail: 0.6 })
  assert.equal(b.flow.fail.share, 0.3)
  assert.equal(b.flow.retry.jitter, 4)
  assert.equal(b.flow.hue, 'blue')
  assert.equal(
    trafficOf(fix, parts, true, fix, 12).flow.fail,
    undefined,
    'önceki hata yoksa uydurulmaz',
  )
  assert.equal(trafficOf('2500 istek aynı anda gelir.', parts, true, 'x', 12).flow.count, 2500)
})

test('S42: anlatımda geçtiği an başlar', () => {
  assert.equal(when('a b c d', 'zzz', 10), 4.3)
  assert.ok(when('Önce bekler. Sonra yirmi yedi istek gelir.', 'yirmi yedi', 20) > 5)
})

test('S42: örnek belgeden taslak sayaç, durum ve trafik içerir, resim sahneler arasında korunur', async () => {
  const { readFile } = await import('node:fs/promises')
  const md = await readFile(new URL('../examples/bolum-01/tekrar-deneme.md', import.meta.url), 'utf8')
  const d = draftFromOutline(parseDoc(md))
  const by = (title) => d.scenes.find((s) => s.title === title)
  const counts = by('Tekrar denemeler çarpılır').events.filter((e) => 'count' in e)
  assert.deepEqual(
    counts.map((e) => e.value),
    [0, 3, 9, 27],
  )
  const herd = by('Herkes aynı anda dener').diagram
  assert.deepEqual(herd.traffic[0].route, ['laptop', 'load', 'rack', 'data'])
  assert.equal(herd.traffic[0].fail.at, 'rack')
  assert.ok(by('Zaman aşımı ne söyler?').events.some((e) => e.state === 'data' && e.is === 'slow'))
  assert.ok(by('Zaman aşımı ne söyler?').events.some((e) => e.state === 'load' && e.is === 'fail'))
  assert.deepEqual(
    by('Herkes aynı anda dener').diagram.nodes.map((n) => n.label),
    ['İstemci', 'Ağ geçidi', 'Sipariş servisi', 'Veritabanı'],
  )
  // The draft is still a valid project.
  const r = fromYaml(toDraftYaml(d))
  assert.ok(r.ok, JSON.stringify(r.errors ?? []))
})
