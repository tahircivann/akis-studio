import { type Project, type Scene, makeProject, uid } from './model.ts'
import { type Mark, type MarkType } from './marks.ts'
import { type Code, emptyCode } from './code.ts'
import { planFromQuestion } from './plan.ts'

// Three editable pilot lessons. Each shows a wrong result, the mechanism, a before/after
// comparison under the same conditions, and where the fix stops working. All numbers are
// simulated and labelled as such; nothing calls a live system.
type Row = {
  kind: Scene['kind']
  title: string
  seconds: number
  notes: string
  marks?: [MarkType, number][]
  code?: Partial<Code> & { link?: [number, number, number] }
  sim?: boolean
}
const marks = (list: [MarkType, number][]): Mark[] =>
  list.map(([type, t], i) => ({ id: 'p' + i, type, t }))
function build(
  name: string,
  question: string,
  [source, sourceName]: [string, string],
  condition: string,
  rows: Row[],
): Project {
  const p = makeProject(name, { scenes: [], cards: [] })
  p.plan = planFromQuestion(question, 'Konuyu yeni öğrenen geliştiriciler')
  p.plan.cards = p.plan.cards.map((c, i) => ({ ...c, source: i === 2 ? source : c.source }))
  p.scenes = rows.map((r) => {
    const code = r.code && { ...emptyCode(), ...r.code }
    if (code && r.code?.link) {
      const [line, node, t] = r.code.link
      code.links = [{ id: uid().slice(0, 8), line, node, t, text: code.text.split('\n')[line] }]
    }
    return {
      id: uid(),
      kind: r.kind,
      title: r.title,
      seconds: r.seconds,
      notes: r.notes,
      ...(r.marks ? { marks: marks(r.marks) } : {}),
      ...(code ? { code } : {}),
      ...(r.sim ? { sim: true } : {}),
    }
  })
  p.cards = [
    { q: question, a: rows[1].notes, level: 0, due: 0 },
    { q: 'Bu çözüm hangi koşulda geçerli?', a: condition, level: 0, due: 0 },
    { q: 'Kaynak', a: sourceName, level: 0, due: 0 },
  ]
  return p
}

export const pilots: Record<string, () => Project> = {
  'Pilot 1 · Bir tık, iki sipariş': () =>
    build(
      'Bir tık, iki sipariş',
      'Bir kez tıkladım, neden iki sipariş oluştu?',
      ['https://docs.stripe.com/api/idempotent_requests', 'Stripe API belgeleri · Yinelenen istekler'],
      'Sunucu işlem anahtarını sonucu ile birlikte saklıyorsa ve istemci aynı anahtarı aynı gövdeyle tekrar gönderiyorsa geçerlidir.',
      [
        {
          kind: 'text',
          title: 'Bir tık, iki sipariş?',
          seconds: 12,
          notes: 'Burada tek bir tıklama var. Peki veritabanındaki ikinci siparişi kim oluşturdu?',
        },
        {
          kind: 'flow',
          title: 'Önce · yanıt kayboluyor',
          seconds: 33,
          sim: true,
          notes:
            'İlk istek siparişi oluşturuyor ama yanıt ağda kayboluyor. İstemci zaman aşımı görüyor ve aynı isteği yeniden gönderiyor. Sayaç ikiye çıkıyor.',
          marks: [
            ['request', 0],
            ['timeout', 3],
            ['retry', 6],
            ['success', 7],
          ],
        },
        {
          kind: 'db',
          title: 'İkinci INSERT',
          seconds: 35,
          sim: true,
          notes:
            'Sunucu ikinci isteğin bir tekrar olduğunu bilmiyor. Aynı içerik ikinci kez yazılıyor. Diyagramı ikinci INSERT anında durduralım.',
          marks: [
            ['request', 0],
            ['hold', 0.6],
          ],
          code: {
            lang: 'sql',
            text: 'INSERT INTO orders (user_id, total)\nVALUES (42, 120);\n-- ikinci istek: aynı satır tekrar\nINSERT INTO orders (user_id, total)\nVALUES (42, 120);',
            link: [3, 1, 0],
          },
        },
        {
          kind: 'api',
          title: 'Sonra · aynı anahtarla tekrar',
          seconds: 55,
          sim: true,
          notes:
            'Aynı koşullarda istemci her işlem için bir anahtar üretiyor ve tekrar denerken aynı anahtarı kullanıyor. Sunucu tamamlanmış işlemin sonucunu döndürüyor. Sayaç birde kalıyor.',
          code: {
            lang: 'ts',
            text: "const key = crypto.randomUUID()\nawait fetch('/api/orders', {\n  method: 'POST',\n  headers: { 'Idempotency-Key': key },\n  body,\n})\n// Sunucu: anahtar görüldüyse kayıtlı sonucu döndür\nconst done = await results.get(key)\nif (done) return done",
            link: [3, 0, 1],
          },
        },
        {
          kind: 'compare',
          title: 'Sınır · anahtarın sözleşmesi',
          seconds: 50,
          notes:
            'Yeni sipariş yeni anahtar alır. Aynı anahtarla farklı gövde gelirse sunucu reddetmeli. Eşzamanlı iki istek için anahtarı benzersiz kısıtla koru. Anahtarı ne kadar saklayacağın da sözleşmenin parçası.',
        },
        {
          kind: 'text',
          title: 'Zaman aşımı ne söyler?',
          seconds: 25,
          notes:
            'Zaman aşımı, sunucuda ne olduğunu tek başına söylemez. Para veya stok değiştiren her isteğe bir işlem anahtarı ver.',
        },
      ],
    ),
  'Pilot 2 · Eşzamanlı tekrarlar ve jitter': () =>
    build(
      'Eşzamanlı tekrarlar ve jitter',
      'Neden bütün istemciler aynı anda tekrar deniyor?',
      [
        'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/',
        "AWS Builders' Library · Zaman aşımı, yeniden deneme ve jitter",
      ],
      'Tekrarlanan istek güvenliyse (idempotent) ve deneme sayısı ile toplam bekleme sınırlıysa geçerlidir. Kalıcı hatalarda jitter yükü azaltmaz.',
      [
        {
          kind: 'text',
          title: 'Hepsi aynı anda mı?',
          seconds: 12,
          notes: 'Servis bir saniyeliğine düştü. Geri geldiği anda yine düşüyor. Neden?',
        },
        {
          kind: 'backoff',
          title: 'Önce · eşit bekleme',
          seconds: 40,
          sim: true,
          notes:
            'Bin istemci aynı hatayı aynı anda görüyor ve hepsi tam bir saniye bekliyor. Tekrarlar aynı ana yığılıyor, servis toparlanamıyor.',
          marks: [
            ['request', 0],
            ['timeout', 0.95],
            ['retry', 1],
            ['timeout', 1.95],
            ['retry', 2],
            ['timeout', 2.95],
            ['retry', 3],
            ['timeout', 3.95],
          ],
        },
        {
          kind: 'cluster',
          title: 'Neden · aynı saniyede bin istek',
          seconds: 32,
          sim: true,
          notes:
            'Hata herkese aynı anda ulaştı, bekleme süresi de herkes için aynı. Servis açıldığı saniyede bütün tekrarlar birlikte geliyor. Kapasiteyi aşan yük servisi yeniden düşürüyor.',
          marks: [
            ['request', 0],
            ['timeout', 0.95],
            ['retry', 1],
            ['hold', 1.5],
          ],
        },
        {
          kind: 'backoff',
          title: 'Sonra · artan ve rastgele gecikme',
          seconds: 45,
          sim: true,
          notes:
            'Aynı koşullarda her istemci bekleme süresini katlıyor ve rastgele bir pay ekliyor. Tekrarlar zamana yayılıyor, dördüncü deneme başarılı oluyor.',
          marks: [
            ['request', 0],
            ['timeout', 0.95],
            ['retry', 1.4],
            ['timeout', 2.35],
            ['retry', 4.1],
            ['timeout', 5.05],
            ['retry', 9.3],
            ['success', 10.25],
          ],
          code: {
            lang: 'ts',
            text: 'const base = 1000\nfor (let attempt = 0; attempt < 4; attempt++) {\n  const cap = base * 2 ** attempt\n  await sleep(Math.random() * cap) // tam jitter\n  if (await send()) break\n}',
            link: [3, 1, 1.4],
          },
        },
        {
          kind: 'compare',
          title: 'Sınır · kalıcı hata',
          seconds: 45,
          notes:
            'Jitter yükü dağıtır ama kalıcı bir hatayı düzeltmez. Deneme sayısını ve toplam süreyi sınırla, yalnızca güvenli istekleri tekrarla.',
        },
        {
          kind: 'text',
          title: 'Bekle, ama aynı anda değil',
          seconds: 20,
          notes:
            'Tekrar denemek yük ekler. Bekleme süresine rastgelelik ekle ve deneme sayısını sınırla.',
        },
      ],
    ),
  'Pilot 3 · Eski fiyat ve önbellek': () =>
    build(
      'Eski fiyat ve önbellek',
      'Önbellek neden eski fiyatı döndürdü?',
      ['https://redis.io/docs/latest/develop/use-cases/cache-aside/', 'Redis belgeleri · Cache-aside'],
      'Tüm yazmalar aynı geçersizleştirme yolundan geçiyorsa geçerlidir. Silme ile okuma yarışabilir; TTL bu yarışın süresini sınırlar.',
      [
        {
          kind: 'text',
          title: 'Fiyat değişti, ekran değişmedi',
          seconds: 12,
          notes:
            'Fiyatı 120 liradan 99 liraya indirdik. Kullanıcı hâlâ 120 görüyor. Veri nereden geliyor?',
        },
        {
          kind: 'hit',
          title: 'Önce · önbellek eski kopyayı veriyor',
          seconds: 40,
          sim: true,
          notes:
            'Fiyat veritabanında güncellendi ama önbellekteki anahtar silinmedi. Okuma önbellekten döndüğü için eski fiyat TTL bitene kadar görünüyor.',
          marks: [
            ['request', 0],
            ['success', 1],
          ],
        },
        {
          kind: 'miss',
          title: 'Neden · okuma önce önbelleğe bakar',
          seconds: 32,
          sim: true,
          notes:
            'Cache-aside düzeninde uygulama önce önbelleğe bakar, yalnızca anahtar yoksa veritabanına gider. Fiyatı güncelleyen kod önbelleği bilmiyorsa kopya TTL bitene kadar eski kalır.',
          marks: [
            ['request', 0],
            ['hold', 0.7],
          ],
        },
        {
          kind: 'cache',
          title: 'Sonra · yazınca anahtarı sil',
          seconds: 45,
          sim: true,
          notes:
            'Aynı koşullarda güncellemeden sonra ilgili anahtarı siliyoruz. Sonraki okuma önbellekte bulamıyor, veritabanından yeni fiyatı alıp önbelleğe yazıyor.',
          marks: [
            ['request', 0],
            ['timeout', 1],
            ['retry', 1.5],
            ['success', 2.5],
          ],
          code: {
            lang: 'ts',
            text: "await db.query('UPDATE products SET price = $1 WHERE id = $2', [99, id])\nawait cache.del('price:' + id)\n// Sonraki okuma: yoksa veritabanından al\nconst price = (await cache.get('price:' + id)) ?? (await loadAndCache(id))",
            link: [1, 1, 0],
          },
        },
        {
          kind: 'compare',
          title: 'Sınır · yarış ve TTL',
          seconds: 45,
          notes:
            'Silme ile eşzamanlı bir okuma eski değeri tekrar yazabilir. Kısa bir TTL bu durumun süresini sınırlar. Fiyat gibi kritik veride tutarlılık ihtiyacını ayrıca değerlendir.',
        },
        {
          kind: 'text',
          title: 'Yazdığın yerde geçersizleştir',
          seconds: 20,
          notes: 'Önbellek bir kopyadır. Kaynağı değiştiren her yol kopyayı da geçersiz kılmalı.',
        },
      ],
    ),
}
