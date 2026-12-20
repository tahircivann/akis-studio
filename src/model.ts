import type { Demo } from './demo.ts'
import { z } from 'zod'
import { clipMarks, type Mark } from './marks.ts'
import { secretInCode, clipCode, type Code } from './code.ts'
import { diagramError, type Diagram } from './diagram.ts'
export const templates = {
  flow: 'İstek akışı',
  cache: 'Önbellek katmanı',
  miss: 'Cache miss',
  hit: 'Cache hit',
  cluster: 'Yük dengeleme',
  queue: 'Mesaj kuyruğu',
  db: 'Veri erişimi',
  api: 'API sunucusu',
  compare: 'Karşılaştırma',
  redis: 'Redis',
  limit: 'İstek kotası · Normal',
  throttled: 'İstek kotası · 429',
  retry: 'Yeniden deneme · Normal',
  backoff: 'Yeniden deneme · Gecikme',
  breaker: 'Devre kesici · Kapalı',
  open: 'Devre kesici · Açık',
  text: 'Metin kartı',
}
export type Kind = keyof typeof templates
export const kinds = Object.keys(templates) as Kind[]
export const storySchema = z.object({
  scenes: z
    .array(
      z.object({
        title: z.string().min(1).max(64),
        kind: z.enum(kinds),
        notes: z.string().max(2500),
        seconds: z.number().int().min(1).max(600),
      }),
    )
    .min(1)
    .max(40),
  cards: z.array(z.object({ q: z.string().min(1).max(500), a: z.string().min(1).max(1500) })).max(25),
})
export type Story = z.infer<typeof storySchema>
export const cueSchema = z
  .object({
    from: z.number().min(0).max(600),
    to: z.number().positive().max(600),
    text: z.string().min(1).max(150),
  })
  .refine((v) => v.from < v.to)
export type Cue = z.infer<typeof cueSchema>
export type Scene = Story['scenes'][number] & {
  id: string
  voice?: Blob
  demo?: Demo
  trim?: number
  gain?: number
  cues?: Cue[]
  marks?: Mark[]
  code?: Code
  part?: 'opening'
  // Simulated numbers are labelled on screen.
  sim?: boolean
  // Channel style override for this scene. The resolved style is passed to the renderer as look.
  theme?: string
  look?: string
  // Sound effect level 0–1 from the project, passed with the scene like look (sfx.ts).
  fx?: number
  // Where each sentence of the narration starts in the recording; animations are timed to these
  // and move with them when the scene is recorded again (voice.ts lockToSpeech).
  said?: number[]
  // The cold open (hook.ts): this scene seen from `from` seconds; `index` and `length` are the
  // source scene's place and length. Made for output only, never stored.
  hook?: { from: number; index: number; length: number }
  // Own diagram instead of the kind's preset (diagram.ts).
  diagram?: Diagram
}
export type Card = Story['cards'][number] & { level: number; due: number; misses?: number }
export type Project = {
  id: string
  name: string
  scenes: Scene[]
  cards: Card[]
  updated: number
  plan?: import('./plan.ts').Plan
  theme?: string
  // Event sound effects, 0 (off) to 1.
  sfx?: number
  // Cold open: true finds the moment, a scene number looks only in that scene (hook.ts).
  hook?: boolean | number
}
// Attach the style each scene is drawn with: its own override, else the project style.
export const styled = (p: Pick<Project, 'theme' | 'sfx'>, ss: Scene[]) =>
  ss.map((s) => ({ ...s, look: s.theme ?? p.theme, fx: p.sfx }))
export const uid = () => crypto.randomUUID()
export function makeProject(name: string, story: Story): Project {
  return {
    name,
    updated: Date.now(),
    id: uid(),
    scenes: story.scenes.map((s) => ({ ...s, id: uid() })),
    cards: story.cards.map((c) => ({ ...c, level: 0, due: 0 })),
  }
}
export const pad = (n: number) => String(n).padStart(2, '0')
export const clock = (sec: number) => pad(Math.floor(sec / 60)) + ':' + pad(Math.floor(sec % 60))
export const tick = (n: number) => Math.round(n * 10) / 10
export const precise = (n: number) =>
  clock(n) + (Number.isInteger(n) ? '' : '.' + Math.floor((n * 10 + 1e-6) % 10))
export const duration = (ss: Scene[]) => tick(ss.reduce((d, s) => d + s.seconds, 0))
export function at(ss: Scene[], time: number) {
  let start = 0
  for (const [index, s] of ss.entries()) {
    if (time < tick(start + s.seconds) || index === ss.length - 1)
      return { index, offset: Math.max(0, time - start), start }
    start = tick(start + s.seconds)
  }
  throw Error('En az bir sahne gerekiyor.')
}
export function review(card: Card, known: boolean, now = Date.now()): Card {
  const level = known ? Math.min(card.level + 1, 6) : 0
  return {
    ...card,
    level,
    misses: (card.misses || 0) + (known ? 0 : 1),
    due: now + [0, 1, 3, 7, 14, 30, 60][level] * 86400000,
  }
}
// Scan locally, including Turkish case, punctuation and invisible separators.
const compact = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/ı/g, 'i')
    .replace(/[^\p{L}\p{N}]/gu, '')
function blockedName(value: string, extra: string) {
  const cleaned = compact(value)
  const blocked = extra.split(/[,\n]/).map(compact).filter(Boolean)
  return blocked.some((w) => cleaned.includes(w))
    ? 'Yasaklı bir ad bulundu. Özel adları genel terimlerle değiştir.'
    : ''
}
export function risk(value: string, extra = '') {
  const name = blockedName(value, extra)
  if (name) return name
  const visible = value.normalize('NFKC').replace(/[\p{Cf}\u00ad]/gu, '')
  if (
    /https?:\/\/|www\.|git@|\b[\w.-]+@[\w.-]+\.\w+|\b(?:\d{1,3}\.){3}\d{1,3}\b|\b(?:sk-|gh[pousr]_|github_pat_|AKIA|eyJ)[\w-]{8,}|(?:password|token|key|secret|parola|şifre)["']?\s*[:=]\s*\S+|Bearer\s+\S+|\/\w+\/\w+|-----BEGIN [\w ]*PRIVATE KEY-----|(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\//i.test(
      visible,
    )
  )
    return 'Bağlantı, adres veya erişim bilgisi olabilir. Metni genelleştir.'
  return ''
}
export function riskAcross(lines: string[], extra: string) {
  return risk(lines.join('\n'), extra) || (lines.length > 1 ? risk(lines.join(''), extra) : '')
}
export function codeRisk(value: string, extra: string) {
  return blockedName(value, extra) || secretInCode(value.normalize('NFKC').replace(/\p{Cf}/gu, ''))
}
export function checkProject(p: Project, extra: string) {
  // Check contiguous subtitles separately. Scene titles and notes may sit
  // between adjacent cues in the project object but not in an SRT export.
  const entries: [string, string][] = [['Proje adı', p.name]]
  const cues: string[] = []
  p.scenes.forEach((s, i) => {
    const prefix = 'Sahne ' + (i + 1) + ' · '
    entries.push([prefix + 'Başlık', s.title], [prefix + 'Notlar', s.notes])
    for (const n of s.diagram?.nodes ?? []) entries.push([prefix + 'Diyagram', n.label])
    for (const m of s.marks ?? [])
      if (m.text && m.type !== 'term') entries.push([prefix + 'İşaret', m.text])

    for (const c of s.cues ?? []) {
      cues.push(c.text)
      entries.push([prefix + 'Altyazı', c.text])
    }
  })
  p.cards.forEach((card, i) => entries.push(['Kart ' + (i + 1), card.q], ['Kart ' + (i + 1), card.a]))
  // Allow public references and code routes while checking credentials
  // and user-defined names in source fields and stored line snapshots.
  if (p.plan) {
    const plan = p.plan
    entries.push(['Teknik soru', plan.question], ['Hedef izleyici', plan.audience])
    for (const [i, card] of plan.cards.entries()) {
      const label = 'Plan kartı ' + (i + 1)
      entries.push([label, card.title], [label, card.note])
      const reason = codeRisk(card.source, extra)
      if (reason) return label + ' · Kaynak · ' + reason
    }
    for (const [i, o] of plan.openings.entries()) {
      const label = 'Açılış ' + (i + 1)
      entries.push([label, o.title], [label, o.hook], [label, o.cover])
    }
  }
  for (const [i, s] of p.scenes.entries()) {
    // An invalid diagram is never stored.
    const broken = s.diagram ? diagramError(s.diagram) : ''
    if (broken) return 'Sahne ' + (i + 1) + ' · Diyagram · ' + broken
    // Terminal lines are commands: paths and flags are fine, keys and blocked names are not.
    const shell = (s.marks ?? [])
      .filter((m) => m.type === 'term')
      .map((m) => [m.text ?? '', m.reply ?? ''].join('\n'))
      .join('\n')
    const shellRisk = shell && codeRisk(shell, extra)
    if (shellRisk) return 'Sahne ' + (i + 1) + ' · Terminal · ' + shellRisk
    if (!s.code) continue
    const reason = codeRisk([s.code.text, ...s.code.links.map((l) => l.text)].join('\n'), extra)
    if (reason) return 'Sahne ' + (i + 1) + ' · Kod · ' + reason
  }
  const warning = risk(entries.map((e) => e[1]).join('\n'), extra) || riskAcross(cues, extra)
  if (!warning) return ''
  for (const [field, value] of entries) {
    const reason = risk(value, extra)
    if (reason) return field + ' · ' + reason
  }
  return 'Alanlar arasında · ' + warning
}
type Row = [Kind, string, number, string]
type QA = [string, string]
function lesson(rows: Row[], qs: QA[]): Story {
  return {
    scenes: rows.map(([kind, title, seconds, notes]) => ({ kind, title, seconds, notes })),
    cards: qs.map(([q, a]) => ({ q, a })),
  }
}
export const lessons = {
  'Önbellekleme Nasıl Çalışır?': lesson(
    [
      [
        'flow',
        'İsteğin yolculuğu',
        12,
        'Bir kullanıcı uygulamayı açtığında ne olur? İstemci, API sunucusuna bir istek gönderir. Sunucu da veriyi almak için veritabanına gider.',
      ],
      [
        'cache',
        'Önbellek katmanı',
        18,
        'Aynı ürün sayfasını binlerce kişi açarsa ne olur? Her defasında veritabanına gitmek yerine, sık okunan verilerin bir kopyasını Redis gibi hızlı bir bellekte tutabiliriz.',
      ],
      [
        'miss',
        'Cache miss',
        15,
        'İlk istekte anahtar önbellekte bulunmaz. Sunucu veriyi veritabanından okur, belirli bir süre için önbelleğe yazar ve yanıtı kullanıcıya gönderir.',
      ],
      [
        'hit',
        'Cache hit',
        12,
        'Aynı istek tekrar geldiğinde veri hâlâ geçerliyse sunucu yanıtı doğrudan önbellekten döner. Veritabanına gitmeye gerek kalmaz.',
      ],
      [
        'compare',
        'Performans ve tutarlılık',
        18,
        'Okumalar hızlanır ama eski veri gösterme riski doğar. Fiyat güncellendiğinde ilgili anahtarı silmek ve bir geçerlilik süresi belirlemek bu riski azaltır. Sizce hangi veriler hiç önbelleğe alınmamalı?',
      ],
    ],
    [
      [
        'Cache-aside nasıl çalışır?',
        'Uygulama önce önbelleğe bakar. Veri yoksa kaynaktan alır, önbelleğe yazar ve yanıt verir.',
      ],
      [
        'TTL neyi sınırlar?',
        'Kaydın yeniden yüklenmeden saklanacağı süreyi. Kısa TTL daha güncel veri, daha fazla kaynak yükü demektir.',
      ],
      [
        'Cache stampede nasıl önlenir?',
        'Aynı anahtar için istekleri birleştir, TTL sürelerine rastgele sapma ekle veya arka planda yenile.',
      ],
      [
        'Redis erişilemezse ne olur?',
        'Kısa zaman aşımı, devre kesici ve istek sınırıyla kaynağı koru. Kritik olmayan işlemlerde eski veri sunmayı değerlendir.',
      ],
      [
        'Önbelleğin başarısını nasıl ölçersin?',
        'Hit oranı, p95 gecikme, kaynak yükü ve tutarsız veri oranını birlikte izle.',
      ],
    ],
  ),
  'Yük Dengeleme': lesson(
    [
      [
        'api',
        'Tek sunucunun sınırı',
        12,
        'Ani trafik artışında istekler sıraya girer. CPU, bellek ve yanıt sürelerini birlikte inceleyelim.',
      ],
      [
        'cluster',
        'Yatay ölçekleme',
        15,
        'Yük dengeleyici gelen istekleri sağlıklı sunuculara dağıtır. Round robin sırayla, least connections ise aktif bağlantı sayısına göre seçim yapar.',
      ],
      [
        'db',
        'Yeni darboğaz',
        12,
        'Sunucu sayısı artsa da veri kaynağı aynı kalabilir. Bağlantı havuzlarının toplam kapasitesini kontrol edelim.',
      ],
    ],
    [
      [
        'Sağlıksız bir sunucu nasıl çıkarılır?',
        'Hazır olma kontrolleri ile yeni trafiği kes, devam eden bağlantıları kontrollü kapat.',
      ],
      [
        'Oturumu nerede tutarsın?',
        'Paylaşılan bir depoda veya gereksinime uygun imzalı bir belirteçte. Yapışkan oturumun hata anındaki maliyetini değerlendir.',
      ],
    ],
  ),
  'Asenkron Mesajlaşma': lesson(
    [
      [
        'flow',
        'Uzun süren işlemler',
        10,
        'Bir sipariş onayında e-posta sağlayıcısını beklemek yanıt süresini uzatır.',
      ],
      [
        'queue',
        'Mesaj kuyruğu',
        14,
        'Bildirim işini kuyruğa ekleyelim. Tüketici kendi hızında çalışabilir. Mesajın kalıcı olarak teslim edildiğini doğrulamak gerekir.',
      ],
      [
        'db',
        'Tekrarlanan teslimat',
        14,
        'Tüketici işlemi kaydettikten sonra onay göndermeden çökerse mesaj yeniden gelebilir. Benzersiz işlem kimliğini aynı veritabanı işlemi içinde kaydedelim.',
      ],
    ],
    [
      [
        'Kuyruk neden büyür?',
        'Giriş hızı tüketim hızını aşıyor olabilir. En eski işin yaşını ve hataları kontrol et.',
      ],
      [
        'Başarısız mesajı nasıl yönetirsin?',
        'Sınırlı ve gecikmeli yeniden deneme, ardından ayrı bir hata kuyruğu kullan.',
      ],
    ],
  ),
  'API ve Idempotency': lesson(
    [
      [
        'flow',
        'Aynı istek iki kez gelirse',
        12,
        'Bir sipariş oluşuyor ama yanıt ağda kayboluyor. İstemci tekrar gönderdiğinde iki sipariş oluşmasını nasıl önleriz?',
      ],
      [
        'api',
        'İşlem anahtarı',
        14,
        'Her yeni işlem için farklı bir anahtar üretelim. Tekrar denemelerde aynı anahtar ve gövde kullanılmalı.',
      ],
      [
        'db',
        'Eşzamanlı istekler',
        18,
        'Kullanıcı ve işlem anahtarını birlikte benzersiz yapalım. Siparişi ve sonucu aynı transaction içinde saklayalım. Harici işlemler için ayrıca güvenli teslimat tasarlamak gerekir.',
      ],
    ],
    [
      [
        'Aynı anahtarla farklı veri gelirse?',
        'İlk istek gövdesinin özetini sakla ve uyuşmazlığı reddet.',
      ],
      [
        'Önce okuyup sonra yazmak yeterli mi?',
        'İki istek aynı anda boş sonuç alabilir. Atomik yazma ve benzersizlik kısıtı kullan.',
      ],
    ],
  ),
  'Dayanıklı API tasarımı': lesson(
    [
      [
        'limit',
        'İstek kotası',
        10,
        'Bir istemciye her dakika belirli bir istek hakkı ayırıyoruz. Hakkı olan istemcinin isteği uygulamaya geçiyor.',
      ],
      [
        'throttled',
        'Kota aşılırsa',
        12,
        'Kota bitince istek sunucuya ulaşmadan 429 döner. Retry-After başlığı bir sonraki deneme zamanını bildirebilir.',
      ],
      [
        'retry',
        'İlk denemede başarı',
        10,
        'İstek başarılı olduğunda yeniden denemeye gerek yok. Hangi hataların geçici olduğunu önceden tanımlayalım.',
      ],
      [
        'backoff',
        'Artan bekleme süresi',
        18,
        'Geçici bir hata sonrasında bir, iki ve dört saniye bekliyoruz. Üretimde rastgele sapma ekleyerek eşzamanlı tekrarları azaltırız. Güvenli işlemlerde bile deneme sayısını sınırlamalıyız.',
      ],
      [
        'breaker',
        'Devre kapalı',
        10,
        'Sağlıklı bir hizmette devre kapalıdır. Çağrı geçer, devre kesici son hata oranını izler.',
      ],
      [
        'open',
        'Devre açık',
        14,
        'Hata eşiği aşılınca devre açılır. Çağrılar hizmete iletilmeden reddedilir. Bekleme süresinden sonra yarı açık durumda sınırlı sayıda deneme yapılır.',
      ],
    ],
    [
      [
        '429 yanıtında istemci nasıl davranmalı?',
        'Retry-After değerine uy. Tekrarların güvenli ve sınırlı olmasını sağla.',
      ],
      ['Neden jitter kullanılır?', 'Birden çok istemcinin aynı anda yeniden denemesini azaltır.'],
      [
        'Yarı açık durum ne işe yarar?',
        'Sınırlı sayıda çağrıyla bağımlılığın toparlanıp toparlanmadığını sınar.',
      ],
    ],
  ),
}
export const demoName = Object.keys(lessons)[0] as keyof typeof lessons
export function draft(name: string, note: string): Story {
  const lines = note
    .trim()
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 40)
  const source = lines.length ? lines : [name]
  return lesson(
    source.map((line, i) => {
      const [head, ...rest] = line.split('|')
      const title =
        (rest.length ? head : i === 0 ? name : 'Adım ' + (i + 1)).trim().slice(0, 64) || name
      const body = rest.length ? rest.join('|').trim() : line
      const normalized = line.replace(/İ/g, 'i')
      const kind: Kind = /429|kota dolu/i.test(normalized)
        ? 'throttled'
        : /rate limit|istek kotası/i.test(normalized)
          ? 'limit'
          : /backoff|503/i.test(normalized)
            ? 'backoff'
            : /retry|yeniden dene/i.test(normalized)
              ? 'retry'
              : /açık devre/i.test(normalized)
                ? 'open'
                : /circuit breaker|devre kesici/i.test(normalized)
                  ? 'breaker'
                  : /redis|cache|önbellek/i.test(normalized)
                    ? 'cache'
                    : /queue|kuyruk|mesaj/i.test(normalized)
                      ? 'queue'
                      : /load balanc|dağıt|denge/i.test(normalized)
                        ? 'cluster'
                        : /database|veritabanı|sql/i.test(normalized)
                          ? 'db'
                          : /api|http|istek/i.test(normalized)
                            ? 'flow'
                            : 'text'
      return [kind, title, Math.min(600, Math.max(8, Math.ceil(body.split(/\s+/).length / 2))), body]
    }),
    source
      .slice(0, 10)
      .map((line, i) => [
        name + ' • ' + (i + 1) + '. adımı nasıl açıklarsın? Kararının maliyeti ve alternatifi ne?',
        line.slice(0, 1500),
      ]),
  )
}

export function splitScene(scenes: Scene[], index: number, offset: number) {
  const scene = scenes[index],
    left = tick(offset)
  if (left < 0.1 || left >= scene.seconds) return scenes
  const right = {
    ...scene,
    id: uid(),
    seconds: tick(scene.seconds - left),
    cues: clipCues(scene.cues, left, tick(scene.seconds - left)),
    marks: clipMarks(scene.marks, left, tick(scene.seconds - left)),
    code: clipCode(scene.code, left, tick(scene.seconds - left)),
    trim: scene.voice ? Math.min(600, (scene.trim || 0) + left) : 0,
    // Each half holds part of the text's speech: no longer one sentence list.
    said: undefined,
    demo: scene.demo && {
      ...scene.demo,
      offset: Math.min(scene.demo.duration, scene.demo.offset + left),
    },
  }
  return [
    ...scenes.slice(0, index),
    {
      ...scene,
      seconds: left,
      said: undefined,
      cues: clipCues(scene.cues, 0, left),
      marks: clipMarks(scene.marks, 0, left),
      code: clipCode(scene.code, 0, left),
    },
    right,
    ...scenes.slice(index + 1),
  ]
}
export function chapters(p: Project) {
  let t = 0
  return (
    p.name +
    '\n\n' +
    p.scenes
      .map((s) => {
        const start = t
        t = tick(t + s.seconds)
        return clock(start) + ' ' + s.title
      })
      .join('\n')
  )
}

export function clipCues(cues: Cue[] | undefined, shift: number, length: number) {
  return cues
    ?.map((c) => ({
      ...c,
      from: Math.max(0, Math.round((c.from - shift) * 1000) / 1000),
      to: Math.min(length, Math.round((c.to - shift) * 1000) / 1000),
    }))
    .filter((c) => c.to > c.from)
}
export function timecode(n: number, vtt = false) {
  const ms = Math.round(n * 1000)
  return (
    pad(Math.floor(ms / 3600000)) +
    ':' +
    clock((ms / 1000) % 3600) +
    (vtt ? '.' : ',') +
    String(ms % 1000).padStart(3, '0')
  )
}
export function subtitles(scenes: Scene[], vtt: boolean) {
  let start = 0,
    idx = 0
  const rows: string[] = []
  for (const s of scenes) {
    for (const cue of s.cues ?? []) {
      const text = cue.text
        .replace(/\s+/g, ' ')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
      rows.push(
        (vtt ? '' : ++idx + '\n') +
          timecode(start + cue.from, vtt) +
          ' --> ' +
          timecode(start + cue.to, vtt) +
          '\n' +
          text,
      )
    }
    start = tick(start + s.seconds)
  }
  return (vtt ? 'WEBVTT\n\n' : '') + rows.join('\n\n') + '\n'
}
export function dueCards(projects: Project[], now = Date.now()) {
  return projects
    .flatMap((p) => p.cards.map((card, index) => ({ id: p.id, index, card })))
    .filter((r) => r.card.due <= now)
    .sort((a, b) => a.card.due - b.card.due)
}

// Cut a sentence out of a scene, or replace it with a new reading, without touching the original
// audio. The scene is split around the range, so later captions, marks and chapters keep their
// place relative to the audio and move by the same amount in the video.
export function replaceRange(
  scenes: Scene[],
  index: number,
  from: number,
  to: number,
  reading?: { voice: Blob; seconds: number },
) {
  const s = scenes[index]
  from = tick(Math.max(0, from))
  to = tick(Math.min(s.seconds, to))
  if (to - from < 0.1) return null
  // Everything that sits inside the range, or is cut through by its edges, is reported before applying.
  const inside = (t: number) => t >= from && t < to
  const conflicts = {
    cues: (s.cues ?? []).filter((c) => c.from < to && c.to > from),
    split: (s.cues ?? []).filter((c) => (c.from < from && c.to > from) || (c.from < to && c.to > to)),
    marks: (s.marks ?? []).filter((m) => inside(m.t)),
    links: (s.code?.links ?? []).filter((l) => inside(l.t)),
  }
  let next = to < s.seconds ? splitScene(scenes, index, to) : scenes
  let middle = index
  if (from > 0) {
    next = splitScene(next, index, from)
    middle = index + 1
  }
  const text = conflicts.cues
    .map((c) => c.text)
    .join(' ')
    .slice(0, 150)
  const replaced: Scene | null = !reading
    ? null
    : {
        ...next[middle],
        voice: reading.voice,
        trim: 0,
        gain: 1,
        seconds: tick(Math.min(600, Math.max(0.1, reading.seconds))),
        cues: text ? [{ from: 0, to: tick(Math.min(600, Math.max(0.1, reading.seconds))), text }] : [],
        marks: [],
        code: next[middle].code && { ...next[middle].code!, links: [] },
      }
  const out = replaced
    ? next.map((x, i) => (i === middle ? replaced : x))
    : next.filter((_, i) => i !== middle)
  if (out.length > 40) return null
  return { scenes: out, conflicts, delta: tick((replaced?.seconds ?? 0) - (to - from)), at: middle }
}
