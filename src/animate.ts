// What a section's prose says happens → the studio's built-in animations. A document that says
// "three tries at each of three layers make twenty-seven requests" gets a counter that climbs
// 3, 9, 27; "the database slows down" turns the database amber; "every client retries at once"
// sends hundreds of requests down the chain. Only what the text states is drawn: no number,
// state or failure is invented, and nothing here needs a model.
import { textLimits } from './marks.ts'
import type { Flow } from './diagram.ts'
import type { Part } from './outline.ts'

// ---------- Numbers, in digits or in Turkish words ----------
const units: Record<string, number> = {
  iki: 2,
  üç: 3,
  dört: 4,
  beş: 5,
  altı: 6,
  yedi: 7,
  sekiz: 8,
  dokuz: 9,
  on: 10,
  yirmi: 20,
  otuz: 30,
  kırk: 40,
  elli: 50,
  altmış: 60,
  yetmiş: 70,
  seksen: 80,
  doksan: 90,
}
export type Num = { value: number; at: number; end: number; next: string }
// "bir" is only a number inside a bigger one ("bir milyon"); alone it is the article.
export function numbersIn(text: string): Num[] {
  const low = text.toLocaleLowerCase('tr')
  const tokens = [...low.matchAll(/\d[\d.]*(?:,\d+)?|\p{L}+/gu)]
  const out: Num[] = []
  let i = 0
  while (i < tokens.length) {
    const tok = tokens[i][0]
    if (/^\d/.test(tok)) {
      const value = Number(tok.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'))
      if (Number.isFinite(value))
        out.push({
          value,
          at: tokens[i].index,
          end: tokens[i].index + tok.length,
          next: tokens[i + 1]?.[0] ?? '',
        })
      i++
      continue
    }
    let j = i
    let total = 0
    let current = 0
    let any = false
    while (j < tokens.length) {
      const w = tokens[j][0]
      if (w in units) current += units[w]
      else if (w === 'bir' && /^(yüz|bin|milyon)$/.test(tokens[j + 1]?.[0] ?? '')) current += 1
      else if (w === 'yüz') current = (current || 1) * 100
      else if (w === 'bin') {
        total += (current || 1) * 1000
        current = 0
      } else if (w === 'milyon') {
        total += (current || 1) * 1e6
        current = 0
      } else break
      any = true
      j++
    }
    // "yüzde on" is a share, not a count.
    if (any && tokens[i - 1]?.[0] !== 'yüzde') {
      const last = tokens[j - 1]
      out.push({
        value: total + current,
        at: tokens[i].index,
        end: last.index + last[0].length,
        next: tokens[j]?.[0] ?? '',
      })
    }
    i = any ? j : i + 1
  }
  return out
}

// ---------- Timing: an animation starts when the narration says it ----------
// The narration is read at an even pace, so a phrase's place in the text is its place in time.
export function when(narration: string, phrase: string, seconds: number) {
  const low = narration.toLocaleLowerCase('tr')
  const at = low.indexOf(phrase.toLocaleLowerCase('tr'))
  const share = at < 0 ? 0.4 : at / Math.max(1, low.length)
  return Math.round(Math.min(seconds - 1, Math.max(0.8, 0.3 + share * seconds)) * 10) / 10
}

const sentencesOf = (s: string) =>
  s
    .match(/[^.!?…]+[.!?…]*/g)
    ?.map((x) => x.trim())
    .filter(Boolean) ?? []
const upper = (s: string) => s[0].toLocaleUpperCase('tr') + s.slice(1)

// ---------- A counter ----------
// Two shapes count: a list that grows ("3, 9, 27") and repeated tries that multiply ("three
// tries at each layer … twenty-seven requests": a try count n and a power of it in the text).
export type Counting = { label: string; values: number[]; phrase: string }
const multiplier = /^(kez|kere|defa|kat|deneme|denemeyle|tekrar|retry|times|attempts?)$/
export function counting(text: string): Counting | null {
  for (const sentence of sentencesOf(text)) {
    const ns = numbersIn(sentence)
    // A growing series of three or more in one sentence.
    for (let i = 0; i + 2 < ns.length; i++) {
      let k = i
      while (k + 1 < ns.length && ns[k + 1].value > ns[k].value && ns[k + 1].at - ns[k].end < 6) k++
      if (k - i >= 2) {
        const run = ns.slice(i, k + 1)
        return {
          label: labelOf(run[run.length - 1].next),
          values: run.map((n) => n.value),
          phrase: sentence.slice(run[0].at, run[0].end),
        }
      }
    }
  }
  const ns = numbersIn(text)
  for (const n of ns) {
    if (n.value < 2 || n.value > 10 || !multiplier.test(n.next)) continue
    const big = ns.find((m) => m.value > n.value && isPower(m.value, n.value))
    if (!big) continue
    const values = [n.value]
    while (values[values.length - 1] < big.value) values.push(values[values.length - 1] * n.value)
    return { label: labelOf(big.next), values, phrase: text.slice(n.at, n.end) + ' ' + n.next }
  }
  return null
}
function isPower(big: number, n: number) {
  let v = n * n
  while (v < big) v *= n
  return v === big
}
// The counted thing is the word after the biggest number: "yirmi yedi istek" → "İstek sayısı".
function labelOf(word: string) {
  const w = word.replace(/(?:ya|ye|yı|yi|a|e|ı|i|u|ü)$/u, '').replace(/ğ$/u, 'k')
  if (!w || w.length < 3 || multiplier.test(word)) return 'Sayaç'
  return upper(w + ' sayısı').slice(0, textLimits.other)
}

// ---------- Node states ----------
// The verb decides the state and the part named nearest before it is its subject ("the
// database slows down"); a part named after the verb is used when none comes before
// ("the slowing database").
const verbs: [RegExp, 'slow' | 'fail' | 'ok'][] = [
  [/yavaşl|yavaş kal|gecik|tıkan|sıkış|slows?\b|lags?\b/i, 'slow'],
  [
    /çök|hata (?:dön|ver)|yanıt veremez|erişilemez|ulaşılamaz|yine düş|düşer\b|düştü|reddeder|crash|goes down|fails?\b/i,
    'fail',
  ],
  [/toparlan|düzel|iyileş|ayağa kalk|kapanır|recover/i, 'ok'],
]
export type StateEvent = { t: number; state: string; is: 'slow' | 'fail' | 'ok' }
export function statesOf(
  text: string,
  parts: Part[],
  find: (p: Part, s: string) => number,
  narration: string,
  seconds: number,
): StateEvent[] {
  const out: StateEvent[] = []
  const last = new Map<string, string>()
  for (const raw of sentencesOf(text)) {
    // Requests fall into a timeout; the part they were sent to does not fall over.
    const sentence = raw.replace(/zaman aşımına düş\p{L}*/giu, (m) => ' '.repeat(m.length))
    const low = sentence.toLocaleLowerCase('tr')
    const hits: { at: number; is: StateEvent['is']; len: number }[] = []
    for (const [re, is] of verbs)
      for (const m of low.matchAll(new RegExp(re.source, 'gi')))
        hits.push({ at: m.index, is, len: m[0].length })
    hits.sort((a, b) => a.at - b.at)
    for (const h of hits) {
      const seen = parts
        .map((p) => ({ p, at: find(p, sentence) }))
        .filter((x) => x.at >= 0 && x.at !== h.at)
      const before = seen.filter((x) => x.at < h.at).sort((a, b) => b.at - a.at)[0]
      const after = seen.filter((x) => x.at > h.at).sort((a, b) => a.at - b.at)[0]
      // A breaker that "opens" is rejecting requests: that is its failure colour.
      const subject = before?.p ?? after?.p
      if (!subject) continue
      if (last.get(subject.id) === h.is) continue
      last.set(subject.id, h.is)
      out.push({
        t: when(narration, raw.slice(h.at, h.at + h.len + 6).trim() || raw, seconds),
        state: subject.id,
        is: h.is,
      })
    }
    // A breaker that closes lets requests through again.
    const breaker = parts.find((p) => p.item === 'lock')
    if (
      breaker &&
      /devre (?:yeniden )?kapanır|breaker closes/.test(low) &&
      last.get(breaker.id) !== 'ok'
    ) {
      last.set(breaker.id, 'ok')
      out.push({ t: when(narration, 'kapanır', seconds), state: breaker.id, is: 'ok' })
    }
    if (/devre kesici|circuit breaker/i.test(low) && /açılır|opens/.test(low)) {
      const breaker = parts.find((p) => p.item === 'lock')
      if (breaker && last.get(breaker.id) !== 'fail') {
        last.set(breaker.id, 'fail')
        out.push({ t: when(narration, 'açılır', seconds), state: breaker.id, is: 'fail' })
      }
    }
  }
  // Two changes to one part a moment apart would flicker: keep them at least a second apart.
  out.sort((a, b) => a.t - b.t)
  for (let i = 1; i < out.length; i++)
    if (out[i].state === out[i - 1].state && out[i].t - out[i - 1].t < 1)
      out[i].t = Math.round((out[i - 1].t + 1) * 10) / 10
  return out.filter((e) => e.t <= seconds - 0.6)
}

// ---------- Many requests ----------
const crowd =
  /herkes|bütün istemciler|tüm istemciler|binlerce|yüzlerce|aynı anda|dalga|yük altında|ani yük|every client|all clients|thundering herd|thousands/i
const failing = /çök|düş|hata|zaman aşımı|reddeder|timeout|fail/i
const retrying = /tekrar dene|yeniden dene|tekrar deneme|yeniden deneme|\bretry|retries/i
const spreading = /rastgele|jitter|dağıt|sapma|aynı anda gelmesin/i
export type Before = { fail?: number }
// A chain of at least three parts carries the crowd from the first to the last. A failure
// the text names fails at the last part; a scene that only fixes the previous one keeps
// half of its failure, so the fix is seen working on the same load.
export function trafficOf(
  text: string,
  parts: Part[],
  chain: boolean,
  narration: string,
  seconds: number,
  prior: Before = {},
  broken?: string,
): { flow: Flow; fail?: number } | null {
  const low = text.toLocaleLowerCase('tr')
  if (!crowd.test(low) || parts.length < 3 || !chain) return null
  const route = parts.map((p) => p.id)
  const says = numbersIn(text).find(
    (n) => /^(istek|request|istemci|kullanıcı)/.test(n.next) && n.value >= 50,
  )
  const count = Math.min(5000, says?.value ?? 400)
  const share = failing.test(low) ? 0.6 : prior.fail ? prior.fail / 2 : 0
  const spread = spreading.test(low)
  const tries = numbersIn(text).find((n) => n.value >= 1 && n.value <= 6 && multiplier.test(n.next))
  const start = Math.max(0.5, when(narration, crowd.exec(low)?.[0] ?? '', seconds) - 1)
  const flow: Flow = {
    route,
    count,
    start: Math.round(Math.min(start, Math.max(0.5, seconds / 3)) * 10) / 10,
    spread: spread ? 2 : 0.6,
    hop: 0.6,
    ...(share
      ? {
          fail: {
            at: broken && route.includes(broken) ? broken : route[route.length - 1],
            share: Math.round(share * 100) / 100,
          },
        }
      : {}),
    ...(share && (retrying.test(low) || spread)
      ? {
          retry: {
            after: 1,
            jitter: spread ? 4 : 0,
            max: Math.min(6, tries?.value ?? (spread ? 2 : 3)),
          },
        }
      : {}),
    hue: share >= 0.5 ? 'red' : 'blue',
  }
  return { flow, fail: share || undefined }
}
