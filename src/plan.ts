import { z } from 'zod'
import { kinds, type Kind, type Scene, uid, tick } from './model.ts'

// A plan turns one technical question into a promise (the opening) and its proof (five cards).
export const roles = {
  observe: 'Gözlem',
  cause: 'Neden',
  example: 'Çalışır örnek',
  cost: 'Çözümün bedeli',
  decision: 'Son karar',
} as const
export type Role = keyof typeof roles
export const roleOrder = Object.keys(roles) as Role[]

const text = (max: number) => z.string().max(max)
export const planCardSchema = z.object({
  role: z.enum(roleOrder),
  title: z.string().min(1).max(64),
  note: text(2500),
  visual: z.enum(kinds),
  seconds: z.number().min(1).max(600),
  source: text(300),
  edited: z.boolean().optional(),
})
export const openingSchema = z.object({
  title: text(100),
  hook: text(2500),
  cover: z.string().min(1).max(64),
  seconds: z.number().min(3).max(60),
})
export const planSchema = z.object({
  question: z.string().min(1).max(200),
  audience: text(120),
  cards: z.array(planCardSchema).length(5),
  openings: z.array(openingSchema).length(2),
  active: z.number().int().min(0).max(1),
  wpm: z.number().min(60).max(260),
})
export type PlanCard = z.infer<typeof planCardSchema>
export type Opening = z.infer<typeof openingSchema>
export type Plan = z.infer<typeof planSchema>

export const target = { min: 180, max: 300 }
export const defaultWpm = 130
export const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length
export const speakSeconds = (note: string, wpm: number) =>
  Math.max(1, Math.ceil((words(note) / wpm) * 60))

const pilot = /iki sipariş|bir kez tıkla|idempoten/i
// Templates work offline, on GitHub Pages, without a model.
export function planFromQuestion(question: string, audience = ''): Plan {
  const q = question.trim().replace(/\s+/g, ' ').slice(0, 200)
  const who = audience.trim() || 'Backend geliştiricileri'
  const rows: [Role, string, Kind, number, string, string][] = pilot.test(q)
    ? [
        [
          'observe',
          'Bir tık, iki sipariş',
          'flow',
          33,
          'Burada tek bir tıklama var. Peki veritabanındaki ikinci siparişi kim oluşturdu? İlk kayıt oluşuyor ama dönüş oku kesiliyor. İstemci zaman aşımı görüyor, sunucu ise işi bitirmiş.',
          '',
        ],
        [
          'cause',
          'Tekrar gönderilen POST',
          'db',
          35,
          'İstemci aynı POST isteğini yeniden gönderiyor. Sunucu bunun bir tekrar olduğunu bilmiyor ve ikinci INSERT çalışıyor. Diyagramı ikinci INSERT anında durduralım.',
          '',
        ],
        [
          'example',
          'Aynı anahtarla tekrar',
          'api',
          55,
          'İstemci aynı işlem için aynı anahtarı kullanıyor. Sunucu işlemi bu anahtarla ilişkilendiriyor ve tamamlanmış işlemin sonucunu döndürüyor. Sayaç birde kalıyor.',
          'https://docs.stripe.com/api/idempotent_requests',
        ],
        [
          'cost',
          'Sözleşmenin sınırı',
          'compare',
          50,
          'Yeni bir sipariş yeni anahtar alır. Aynı anahtarla farklı içerik gelirse reddedilmeli. Eşzamanlı istekler ve anahtarın saklama süresi sunucu sözleşmesinin parçası.',
          '',
        ],
        [
          'decision',
          'Zaman aşımı ne söyler?',
          'text',
          25,
          'Zaman aşımı, sunucuda ne olduğunu tek başına söylemez. Para veya stok değiştiren her isteğe bir işlem anahtarı ver.',
          '',
        ],
      ]
    : [
        ['observe', 'Ne görüyoruz?', 'flow', 30, 'Önce sonucu göster: ' + q, ''],
        [
          'cause',
          'Neden oluyor?',
          'api',
          40,
          'Mekanizmayı adım adım takip et. Sorunun oluştuğu anı işaretle.',
          '',
        ],
        [
          'example',
          'Çalışan örnek',
          'db',
          50,
          'Aynı koşullarda çözümü dene ve sonucun değiştiğini göster.',
          '',
        ],
        ['cost', 'Bedeli ne?', 'compare', 45, 'Çözümün maliyetini ve çalışmadığı durumu anlat.', ''],
        ['decision', 'Ne zaman kullanmalı?', 'text', 25, 'Kararı tek cümleyle özetle.', ''],
      ]
  const cover = pilot.test(q) ? 'Bir tık, iki sipariş?' : q.replace(/[?!.]+$/, '').slice(0, 40) + '?'
  return {
    question: q,
    audience: who.slice(0, 120),
    wpm: defaultWpm,
    active: 0,
    cards: rows.map(([role, title, visual, seconds, note, source]) => ({
      role,
      title,
      visual,
      seconds,
      note,
      source,
    })),
    openings: [
      {
        title: q.slice(0, 100),
        cover,
        seconds: 15,
        hook: pilot.test(q)
          ? 'Burada tek bir tıklama var. Peki veritabanındaki ikinci siparişi kim oluşturdu?'
          : 'Sonucu ilk karede göster, sonra soruyu sor: ' + q,
      },
      {
        title: (pilot.test(q)
          ? 'Zaman aşımı sipariş yaratır mı?'
          : 'Bunu yanlış biliyor olabilirsin'
        ).slice(0, 100),
        cover: pilot.test(q) ? 'Zaman aşımı yalan söyler' : 'Sık yapılan hata',
        seconds: 15,
        hook: pilot.test(q)
          ? 'İstemci hata gördü ama sipariş oluştu. Zaman aşımı, sunucuda ne olduğunu söylemez.'
          : 'Çoğu ekibin yaptığı hatayı göster, ardından nedenini sor.',
      },
    ],
  }
}

// The opening is a separate scene so swapping it never touches the shared body.
export const openingId = 'opening'
export function openingScene(o: Opening, id = uid()): Scene {
  return { id, part: openingId, kind: 'text', title: o.cover, notes: o.hook, seconds: o.seconds }
}
export function cardScene(c: PlanCard): Scene {
  return { id: uid(), kind: c.visual, title: c.title, notes: c.note, seconds: c.seconds }
}
export function planScenes(plan: Plan): Scene[] {
  return [openingScene(plan.openings[plan.active]), ...plan.cards.map(cardScene)]
}
// Replace only the opening scene. A recorded voice belongs to the old opening, so it is dropped.
export function swapOpening(scenes: Scene[], plan: Plan, active: number): Scene[] {
  const o = plan.openings[active]
  const index = scenes.findIndex((s) => s.part === openingId)
  const next = openingScene(o)
  return index < 0 ? [next, ...scenes] : scenes.map((s, i) => (i === index ? next : s))
}

// Words per minute from recorded scenes: the notes they read and the audio length.
export function measuredWpm(scenes: Scene[]) {
  const rec = scenes.filter((s) => s.voice && words(s.notes) >= 8)
  const seconds = rec.reduce((t, s) => t + s.seconds, 0)
  if (seconds < 10) return null
  return Math.round(
    Math.min(260, Math.max(60, rec.reduce((n, s) => n + words(s.notes), 0) / (seconds / 60))),
  )
}
export function estimate(plan: Plan) {
  const opening = plan.openings[plan.active]
  const cards = plan.cards.map((c) => ({
    title: c.title,
    spoken: speakSeconds(c.note, plan.wpm),
    planned: c.seconds,
  }))
  const each = [
    { title: opening.cover, spoken: speakSeconds(opening.hook, plan.wpm), planned: opening.seconds },
    ...cards,
  ]
  const total = tick(each.reduce((t, s) => t + Math.max(s.spoken, s.planned), 0))
  const avg = total / each.length
  // When the video runs long, point at the scenes that take more than their share.
  const long =
    total > target.max
      ? each
          .map((s, i) => ({ ...s, index: i, seconds: Math.max(s.spoken, s.planned) }))
          .filter((s) => s.seconds > avg)
          .sort((a, b) => b.seconds - a.seconds)
      : []
  return { total, each, long, short: total < target.min }
}

// A model draft has one sentence per role. Apply it only to cards the user has not edited.
const sentence = z.string().trim().min(4).max(400)
export const planDraftSchema = z.object(
  Object.fromEntries(roleOrder.map((r) => [r, sentence])) as Record<Role, typeof sentence>,
)
export type PlanDraft = z.infer<typeof planDraftSchema>
export function applyDraft(plan: Plan, draft: PlanDraft): Plan {
  return {
    ...plan,
    cards: plan.cards.map((c) => (c.edited ? c : { ...c, note: draft[c.role].replace(/\s+/g, ' ') })),
  }
}
