// A document (a Markdown runbook or notes) → an outline → a project in YAML. No model is needed:
// headings become scenes, shell blocks become terminal lines, lists become steps and warnings
// become notes. A local model may later rewrite the narration and the roles (local.ts), but the
// facts on screen (commands, outputs, steps) always come from the document itself.
import { Document, isMap, isSeq } from 'yaml'
import { type Item } from './diagram.ts'
import { textLimits, type NoteTone } from './marks.ts'
import { noteChars, readNeed } from './readability.ts'
import { defaultWpm, speakSeconds, target, words } from './plan.ts'
import { counting, statesOf, trafficOf, when, type Before } from './animate.ts'

export type Warning = { tone: NoteTone; text: string }
export type Shell = { line: 'cmd' | 'out' | 'ask'; text: string; reply?: string }
export type Section = {
  title: string
  prose: string[]
  steps: string[]
  shell: Shell[]
  // Code that is not a shell session. It is counted, not shown: a code scene needs a human cut.
  code: number
  warnings: Warning[]
}
export type Outline = { title: string; intro: string[]; sections: Section[] }

const admonitions: Record<string, NoteTone> = {
  note: 'info',
  tip: 'info',
  important: 'warn',
  warning: 'warn',
  caution: 'danger',
}
// Words that open a warning line, in Turkish and English.
const openers: [RegExp, NoteTone][] = [
  [/^(?:not|bilgi|ipucu|note|info|tip)\s*:/i, 'info'],
  [/^(?:uyarı|önemli|warning|important)\s*:/i, 'warn'],
  [/^(?:dikkat|tehlike|caution|danger)\s*:/i, 'danger'],
]
// A question the tool asks, with the answer typed after it: "Ortam adını yaz: uretim".
const asking =
  /^(.*(?:yaz|gir|onayla|emin misin|enter|type|confirm|continue|\[y\/n\]|\(y\/n\))[^:?]*[:?])\s+(\S.*)$/i
const shellLangs = /^(?:bash|sh|shell|console|zsh|terminal|shellsession|powershell|ps)$/i

// Inline Markdown → plain text. Links keep their text, addresses are dropped.
export function plain(s: string) {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/(\*\*|__|\*|_|`|~~)(\S(?:.*?\S)?)\1/g, '$2')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
const toneOf = (s: string): [NoteTone, string] | null => {
  for (const [re, tone] of openers) if (re.test(s)) return [tone, s.replace(re, '').trim()]
  return null
}

export function parseDoc(md: string): Outline {
  const text = md
    .replace(/\r\n?/g, '\n')
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .replace(/<!--[\s\S]*?-->/g, '')
  const lines = text.split('\n')
  // The section level is the smallest heading level used more than once (or the only one below the title).
  const heads = lines.map((l) => l.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)).filter((m) => !!m)
  const count = (n: number) => heads.filter((h) => h[1].length === n).length
  const levels = [...new Set(heads.map((h) => h[1].length))].sort()
  const level = levels.find((n) => count(n) > 1) ?? levels.find((n) => n > (levels[0] ?? 1)) ?? 2
  const out: Outline = { title: '', intro: [], sections: [] }
  let current: Section | null = null
  let para: string[] = []
  let fence: { lang: string; body: string[] } | null = null
  let quote: { tone: NoteTone | null; body: string[] } | null = null
  const flush = () => {
    const p = plain(para.join(' '))
    para = []
    if (!p) return
    const warn = toneOf(p)
    if (warn && current) current.warnings.push({ tone: warn[0], text: warn[1] })
    else (current ? current.prose : out.intro).push(p)
  }
  const endQuote = () => {
    if (!quote) return
    const p = plain(quote.body.join(' '))
    const warn = toneOf(p)
    const tone = quote.tone ?? warn?.[0] ?? 'warn'
    const body = warn ? warn[1] : p
    quote = null
    if (!body) return
    if (current) current.warnings.push({ tone, text: body })
    else out.intro.push(body)
  }
  const endFence = (f: { lang: string; body: string[] }) => {
    if (!current) return
    const body = f.body.filter((l) => l.trim())
    const prompted = body.some((l) => /^\s*[$❯]\s/.test(l))
    if (!shellLangs.test(f.lang) && !prompted) {
      current.code++
      return
    }
    for (const l of body) {
      if (/^\s*#/.test(l) && !prompted) continue
      const m = l.match(/^\s*[$❯]\s+(.*)$/)
      const ask = l.trim().match(asking)
      if (m) current.shell.push({ line: 'cmd', text: m[1].trim() })
      else if (prompted && ask) current.shell.push({ line: 'ask', text: ask[1], reply: ask[2] })
      else current.shell.push({ line: prompted ? 'out' : 'cmd', text: l.trim() })
    }
  }
  for (const raw of lines) {
    if (fence) {
      if (/^\s*(```|~~~)/.test(raw)) {
        endFence(fence)
        fence = null
      } else fence.body.push(raw)
      continue
    }
    const open = raw.match(/^\s*(?:```|~~~)\s*([\w-]*)/)
    if (open) {
      flush()
      endQuote()
      fence = { lang: open[1] ?? '', body: [] }
      continue
    }
    const h = raw.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
    if (h) {
      flush()
      endQuote()
      const n = h[1].length
      const title = plain(h[2])
      if (n < level && !out.title) out.title = title
      else if (n <= level) {
        current = { title, prose: [], steps: [], shell: [], code: 0, warnings: [] }
        out.sections.push(current)
      } else if (current) para.push(title + '.')
      continue
    }
    const q = raw.match(/^\s*>\s?(.*)$/)
    if (q) {
      flush()
      const ad = q[1].match(/^\[!(\w+)\]\s*(.*)$/)
      if (ad) {
        endQuote()
        quote = { tone: admonitions[ad[1].toLowerCase()] ?? 'warn', body: [ad[2]] }
      } else (quote ??= { tone: null, body: [] }).body.push(q[1])
      continue
    }
    endQuote()
    const item = raw.match(/^\s*(?:\d+[.)]|[-*+])\s+(?:\[[ xX]\]\s+)?(.*)$/)
    if (item) {
      flush()
      const p = plain(item[1])
      const warn = toneOf(p)
      if (!current) out.intro.push(p)
      else if (warn) current.warnings.push({ tone: warn[0], text: warn[1] })
      else if (p) current.steps.push(p)
      continue
    }
    if (!raw.trim()) flush()
    else if (/^\s*(\|.*\||[-=]{3,})\s*$/.test(raw)) flush()
    else para.push(raw)
  }
  if (fence) endFence(fence)
  flush()
  endQuote()
  if (!out.title) out.title = out.sections.length === 1 ? out.sections[0].title : 'Belgeden video'
  return out
}

// ---------- Names that may be internal ----------
// Code-like words: `backticked`, snake_case, dotted.names, kebab-case, CamelCase, ALLCAPS.
const common = new Set(
  'SQL API HTTP HTTPS JSON YAML CLI CPU RAM URL URI TLS SSL SSH DNS TCP UDP GPU CSV PDF HTML CSS REST CRUD UUID UTC ID OK GB MB KB TB TTL ETL PR CI CD VM OS UI UX AI ML LLM DB IO NOT AND OR'.split(
    ' ',
  ),
)
const shapes = [
  /\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/gi,
  /\b[a-z][\w]*(?:\.[a-z][\w-]*)+\b/gi,
  /\b[a-z][a-z0-9]*(?:-[a-z0-9]+){1,}\b/g,
  /\b[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+\b/g,
  /\b[A-Z][A-Z0-9]{2,}(?:_[A-Z0-9]+)*\b/g,
]
const commonWords = /^(?:e-posta|ön-|çok-|yeniden-|re-|pre-|non-|co-|e\.g|i\.e|vb\.|örn\.)/i
export type Name = { name: string; count: number }
export function findNames(md: string, keep: string[] = []): Name[] {
  const counts = new Map<string, number>()
  const kept = new Set(keep.map((k) => k.toLowerCase()))
  const add = (w: string) => {
    w = w.replace(/^[-.]+|[-.]+$/g, '')
    if (w.length < 3 || /^\d/.test(w) || common.has(w) || kept.has(w.toLowerCase())) return
    if (commonWords.test(w) || /^\d+(?:\.\d+)+$/.test(w)) return
    counts.set(w, (counts.get(w) ?? 0) + 1)
  }
  const prose = md
    .replace(/\[![A-Za-z]+\]/g, '')
    .replace(/\]\([^)]*\)/g, ']')
    .replace(/https?:\/\/\S+/g, '')
  for (const m of prose.matchAll(/`([^`\n]+)`/g))
    for (const w of m[1].split(/[\s=:,;'"()[\]{}<>/]+/))
      if (/[_.\-]|[a-z][A-Z]|^[A-Z0-9_]{3,}$/.test(w) && !w.startsWith('-')) add(w)
  for (const re of shapes)
    for (const m of prose.matchAll(re)) {
      // A flag such as --dry-run is a command option, not a name.
      const before = prose[(m.index ?? 0) - 1]
      if (before === '-' || before === '/') continue
      add(m[0])
    }
  // A longer name already covers the shorter ones inside it.
  const list = [...counts].map(([name, count]) => ({ name, count }))
  return list
    .filter(
      (n) => !list.some((o) => o.name !== n.name && o.name.includes(n.name) && o.count >= n.count),
    )
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}
// A generic name in the same shape, from what the name seems to be.
const kinds: [RegExp, string][] = [
  [/tab|tbl|table|tablo/i, 'tablo'],
  [/db|data|store|depo|sql/i, 'depo'],
  [/cache|redis|onbellek/i, 'onbellek'],
  [/queue|topic|kuyruk|stream|sub/i, 'kuyruk'],
  [/bucket|storage|blob|file|dosya/i, 'kova'],
  [/svc|service|servis|api|server/i, 'servis'],
  [/job|task|cron|worker/i, 'is'],
  [/env|stage|prod|dev|ortam/i, 'ortam'],
  [/user|kullanici|account|hesap/i, 'hesap'],
  [/attr|field|column|kolon|alan/i, 'alan'],
]
const letters = 'abcdefghijklmnopqrstuvwxyz'
export function genericNames(names: string[]): Map<string, string> {
  const used = new Map<string, number>()
  const map = new Map<string, string>()
  for (const name of names) {
    const base = kinds.find(([re]) => re.test(name))?.[1] ?? 'ad'
    const n = used.get(base) ?? 0
    used.set(base, n + 1)
    const tag = letters[n % 26] + (n >= 26 ? String(Math.floor(n / 26)) : '')
    const camel = /^[A-Z]/.test(name) && /[a-z]/.test(name)
    const caps = /^[A-Z0-9_]+$/.test(name)
    map.set(
      name,
      camel
        ? base[0].toUpperCase() + base.slice(1) + tag.toUpperCase()
        : caps
          ? (base + '_' + tag).toUpperCase()
          : name.includes('-')
            ? base + '-' + tag
            : base + '_' + tag,
    )
  }
  return map
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Replace every name, longest first, only where it stands alone.
export function anonymize(text: string, map: Map<string, string>) {
  const names = [...map.keys()].sort((a, b) => b.length - a.length)
  if (!names.length) return text
  const re = new RegExp('(?<![\\w.-])(' + names.map(escape).join('|') + ')(?![\\w-])', 'g')
  return text.replace(re, (m) => map.get(m) ?? m)
}

// ---------- Outline → scenes ----------
// Words that point at a part of the system. Labels are generic, so no internal name reaches the screen.
export const roles: [RegExp, Item, string][] = [
  [/yük dengeleyici|load balancer/i, 'load', 'Yük dengeleyici'],
  [/ağ geçidi|gateway|\bproxy/i, 'load', 'Ağ geçidi'],
  [/devre kesici|circuit breaker/i, 'lock', 'Devre kesici'],
  [
    /veritaban|database|\bdb\b|postgres|mysql|tablo|\btable|sql|kayıt|depo\b|depolar|depoda|depodan/i,
    'data',
    'Veritabanı',
  ],
  [/önbellek|cache|redis/i, 'redis', 'Önbellek'],
  [/kuyruk|queue|kafka|pub\/?sub|topic|mesaj/i, 'queue', 'Kuyruk'],
  [/istemci|client|tarayıcı|browser|mobil/i, 'laptop', 'İstemci'],
  [/kullanıcı|\buser|müşteri|operatör/i, 'user', 'Kullanıcı'],
  [/\bapi\b|sunucu|server|servis|service|backend/i, 'rack', 'Servis'],
  [/işçi|worker|\bjob|görev|batch|toplu/i, 'worker', 'İşçi'],
  [/kilit|\block|mutex/i, 'lock', 'Kilit'],
  // "bekle" (wait) is not here: a waiting client is not a scheduler.
  [/cron|zamanla|saat|schedule|\bttl\b/i, 'clock', 'Zamanlayıcı'],
  [/terminal|komut|\bcli\b|araç|\btool|script|betik/i, 'terminal', 'Araç'],
  [/dosya|\bfile|bucket|depolama|storage|yedek|backup|\blog/i, 'file', 'Dosya'],
  [/bulut|cloud|\bgcp\b|\baws\b|azure/i, 'cloud', 'Bulut'],
]
// /i does not fold the Turkish İ and I, so the text is also searched in Turkish lower case
// (same length, so positions agree). Words such as API still match in the original.
function find(re: RegExp, text: string) {
  const at = [text.search(re), text.toLocaleLowerCase('tr').search(re)].filter((n) => n >= 0)
  return at.length ? Math.min(...at) : -1
}
// A service the text names ("sipariş servisi") keeps that name; anything else gets the generic one.
function named(text: string, item: Item, label: string) {
  if (item !== 'rack') return label
  const m = text.match(/(\p{L}{3,}) servis(?:i|ine|inden|inde|ini)?\b/iu)
  if (!m || /^(bu|her|bir|o|şu|yavaşlayan|the)$/i.test(m[1])) return label
  return (m[1][0].toLocaleUpperCase('tr') + m[1].slice(1).toLocaleLowerCase('tr') + ' servisi').slice(
    0,
    24,
  )
}
const actors: Item[] = ['terminal', 'worker', 'rack', 'user', 'laptop']
const stores: Item[] = ['data', 'redis', 'file']
export type Part = { id: string; item: Item; label: string }
// Parts in the order the text first mentions them, at most four for a readable phone frame.
// A section that names fewer than two parts keeps the previous scene's parts, so the picture
// stays the same while the story moves on.
export function partsOf(text: string, shell: boolean, before?: Part[]): Part[] {
  const found = roles
    .map(([re, item, label]) => ({ item, label: named(text, item, label), at: find(re, text) }))
    .filter((p) => p.at >= 0)
    .sort((a, b) => a.at - b.at)
    // One part per kind of thing: the first mention wins.
    .filter((p, i, all) => all.findIndex((q) => q.item === p.item) === i)
  if (shell && !found.some((p) => p.item === 'terminal'))
    found.unshift({ item: 'terminal', label: 'Araç', at: -1 })
  // A section that names at least two parts already on screen, and at most one new one in
  // passing ("the queue grows"), keeps the whole picture: the story moves on, the diagram stays.
  const old = before ? found.filter((p) => before.some((b) => b.item === p.item)).length : 0
  if (
    before &&
    before.length > 2 &&
    old >= 2 &&
    found.length - old <= 1 &&
    (!shell || before.some((p) => p.item === 'terminal'))
  )
    return before
  if (found.length < 2 && before && before.length >= 2) {
    if (!shell || before.some((p) => p.item === 'terminal')) return before
    const tool: Part = { id: 'terminal', item: 'terminal', label: 'Araç' }
    return [tool, ...before].slice(0, 4)
  }
  // A part seen before keeps its name ("Sipariş servisi" stays, not a bare "Servis").
  const parts = found.slice(0, 4).map(({ item, label }) => ({
    id: item,
    item,
    label: before?.find((b) => b.item === item)?.label ?? label,
  }))
  if (!parts.length) parts.push({ id: 'terminal', item: 'terminal', label: 'Araç' })
  if (parts.length === 1 && parts[0].item !== 'data')
    parts.push({ id: 'data', item: 'data', label: 'Veritabanı' })
  return parts
}
// A row of parts across the frame, with a zigzag when four would crowd the labels. A tool that
// reaches several stores stands on the left and the stores stack on the right, so no edge
// crosses another part.
export function layout(n: number, star = false) {
  if (star && n >= 3)
    return Array.from({ length: n }, (_, i) =>
      i === 0
        ? { x: 440, y: 450 }
        : { x: 1160, y: Math.round(450 + (i - 1 - (n - 2) / 2) * (n > 3 ? 210 : 280)) },
    )
  const left = 320
  const right = 1280
  return Array.from({ length: n }, (_, i) => ({
    x: Math.round(n === 1 ? 800 : left + ((right - left) * i) / (n - 1)),
    y: n >= 4 ? (i % 2 ? 540 : 380) : 450,
  }))
}
const cut = (s: string, max: number) => {
  if (s.length <= max) return s
  const short = s.slice(0, max - 1)
  const at = short.lastIndexOf(' ')
  return (at > max * 0.5 ? short.slice(0, at) : short).replace(/[\s,;:.-]+$/, '') + '…'
}
const sentences = (s: string) =>
  s
    .match(/[^.!?…]+[.!?…]*/g)
    ?.map((x) => x.trim())
    .filter(Boolean) ?? []
const round = (n: number) => Math.round(n * 10) / 10

export type Draft = {
  name: string
  // New drafts have event sound effects on (S49).
  sfx?: boolean
  // And a cold open (S48).
  hook?: boolean
  scenes: Record<string, unknown>[]
  cards: { q: string; a: string }[]
}
export type SceneLook = {
  narration?: string
  parts?: Part[]
  flow?: { from: number; to: number; text?: string }[]
}

// The narration a section is read with: its prose, or the title and steps when it has none.
export function narration(s: Section) {
  const prose = s.prose.join(' ')
  if (words(prose) >= 6) return prose
  const steps = s.steps.length ? ' Adımlar: ' + s.steps.slice(0, 5).join(', ') + '.' : ''
  const shell = s.shell.length ? ' Komutu terminalde çalıştırıyoruz.' : ''
  return (s.title.replace(/[.:]$/, '') + '.' + steps + shell + (prose ? ' ' + prose : '')).trim()
}

// One section → one scene in the YAML short form. `look` is what a model may change.
export function sectionScene(s: Section, look: SceneLook = {}, before?: Part[], prior: Before = {}) {
  const notes = look.narration ?? narration(s)
  const text = [s.title, ...s.prose, ...s.steps, ...s.warnings.map((w) => w.text)].join(' ')
  let parts = look.parts ?? partsOf(text, s.shell.length > 0, before)
  // The next scene continues from the parts in story order, not as this scene arranges them.
  const story = parts
  const listed = s.steps.slice(0, 6)
  const shell = s.shell.slice(0, 8)
  // A list goes on the first part that does the work, below it.
  const owner = parts.find((p) => ['terminal', 'worker', 'rack', 'user'].includes(p.item)) ?? parts[0]
  // Below a part in the middle a list would run into its neighbours, so that part moves first.
  const i = parts.indexOf(owner)
  if (listed.length && !shell.length && !look.flow && i > 0 && i < parts.length - 1)
    parts = [owner, ...parts.filter((p) => p !== owner)]
  // A tool that works on several stores reaches each of them; anything else is a chain.
  const star =
    !look.flow && actors.includes(parts[0].item) && parts.slice(1).every((p) => stores.includes(p.item))
  // A part with a list keeps the left half to itself; the others stack on the right.
  const spots = layout(parts.length, star || (listed.length > 0 && !shell.length && parts[0] === owner))
  const nodes = parts.map((p, i) => ({
    id: p.id,
    item: p.item,
    hue: p.item === 'data' || p.item === 'file' ? 'purple' : p.item === 'terminal' ? 'green' : 'blue',
    x: spots[i].x,
    y: spots[i].y,
    label: cut(p.label, 24),
    ...(listed.length && p === owner && !shell.length
      ? { list: { rows: listed.map((r) => cut(r, 32)), side: 'below' } }
      : {}),
  }))
  const flow =
    look.flow ??
    parts.slice(1).map((_, i) => ({
      from: star || parts !== story ? 1 : i + 1,
      to: i + 2,
      text: undefined as string | undefined,
    }))
  const edges = flow.map((f) => parts[f.from - 1].id + ' -> ' + parts[f.to - 1].id)
  // Time comes from speech; what happens on screen is spread over it.
  const seconds = Math.min(60, Math.max(8, speakSeconds(notes, defaultWpm) + 1))
  const events: Record<string, unknown>[] = [{ t: 0.5, focus: owner.id }]
  let t = 1
  for (const line of shell) {
    events.push(
      line.line === 'cmd'
        ? { t: round(t), cmd: cut(line.text, textLimits.term) }
        : line.line === 'ask'
          ? {
              t: round(t),
              ask: cut(line.text, textLimits.term),
              reply: cut(line.reply ?? '', textLimits.reply),
            }
          : { t: round(t), out: cut(line.text, textLimits.term) },
    )
    t += line.line === 'out' ? 0.7 : 1.6
  }
  if (shell.length) events.push({ t: round(t), exit: 0 })
  const free = Math.max(2, seconds - 1.5)
  if (listed.length && !shell.length) {
    const gap = Math.min(3, (free - 1) / listed.length)
    listed.forEach((_, i) => {
      events.push({ t: round(1 + gap * i), step: owner.id, row: i + 1, is: 'run' })
      events.push({ t: round(1 + gap * i + gap * 0.8), step: owner.id, row: i + 1, is: 'done' })
    })
  }
  const sendGap = edges.length ? Math.min(2.5, (free - 1) / (edges.length + 1)) : 0
  flow.forEach((f, i) =>
    events.push({
      t: round(1.2 + sendGap * i),
      send: parts[f.from - 1].id + ' -> ' + parts[f.to - 1].id,
      ...(f.text ? { text: cut(f.text, textLimits.other - 4) } : {}),
    }),
  )
  // What the prose says happens: states, a counter and a crowd of requests (animate.ts).
  const said = [...s.prose, ...s.warnings.map((w) => w.text)].join(' ')
  const at = (p: Part, sentence: string) => {
    const hits = roles
      .filter((r) => r[1] === p.item)
      .map((r) => find(r[0], sentence))
      .filter((n) => n >= 0)
    return hits.length ? Math.min(...hits) : -1
  }
  const counter = counting(said)
  if (counter) {
    const t0 = Math.min(seconds - 1 - 1.5 * counter.values.length, when(notes, counter.phrase, seconds))
    const label = counter.label
    if (t0 >= 0.5) {
      events.push({ t: round(t0), count: label, value: 0 })
      counter.values.forEach((value, i) =>
        events.push({ t: round(t0 + 1 + 1.5 * i), count: label, value }),
      )
    }
  }
  const chain = !star && parts === story && flow.every((f, i) => f.from === i + 1 && f.to === i + 2)
  // Requests fail where the text says something fails, else at the end of the chain.
  const states = statesOf(said, parts, at, notes, seconds)
  const broken = states.filter((e) => e.is === 'fail').pop()?.state
  const crowd = shell.length ? null : trafficOf(said, parts, chain, notes, seconds, prior, broken)
  for (const e of states) events.push(e)
  const shown: { node: string; t: number; need: number }[] = []
  s.warnings.slice(0, 2).forEach((w, i) => {
    // A warning stays on screen for the last part of the scene, next to the part it is about,
    // and comes early enough to be read before the scene ends (S53).
    const about =
      parts.find((p) => find(roles.find((r) => r[1] === p.item)?.[0] ?? /$^/, w.text) >= 0) ??
      parts[parts.length - 1]
    const text = cut(w.text, noteChars)
    const need = readNeed(text)
    const before = shown.find((n) => n.node === about.id)
    const t = Math.max(
      1.5,
      before ? before.t + before.need : 0,
      Math.min(seconds * (0.55 + 0.15 * i), seconds - need),
    )
    // A second warning on the same part would cut the first one short: leave it out.
    if (before && t + need > seconds) return
    shown.push({ node: about.id, t, need })
    events.push({ t: round(t), note: about.id, text, tone: w.tone })
  })
  events.push({ t: round(seconds - 0.4), focus: null })
  events.sort((a, b) => (a.t as number) - (b.t as number))
  const scene = {
    title: cut(s.title, 40),
    kind: 'flow',
    seconds,
    notes: cut(notes, 2400),
    diagram: crowd
      ? { nodes, edges, camera: { breathe: false }, traffic: [crowd.flow] }
      : { nodes, edges },
    events,
  }
  return { scene, parts: story, fail: crowd?.fail }
}

// The whole document → a project. The opening states the promise; cards are taken from warnings and steps.
export function draftFromOutline(o: Outline, looks: (SceneLook | undefined)[] = []): Draft {
  const intro = o.intro.join(' ')
  // The opening keeps the whole introduction while it is short enough to say in about 25 seconds.
  const all = sentences(intro)
  let hook = ''
  for (const s of all) if (words(hook + ' ' + s) <= 55 || !hook) hook = (hook + ' ' + s).trim()
  hook ||= o.title + '. Adım adım bakalım.'
  const scenes: Record<string, unknown>[] = [
    {
      title: cut(o.title, 40),
      kind: 'text',
      seconds: Math.min(20, Math.max(5, speakSeconds(hook, defaultWpm) + 1)),
      notes: cut(hook, 600),
    },
  ]
  let before: Part[] | undefined
  let prior: Before = {}
  for (const [i, s] of o.sections.slice(0, 12).entries()) {
    const scene = sectionScene(s, looks[i], before, prior)
    before = scene.parts
    prior = { fail: scene.fail }
    scenes.push(scene.scene)
  }
  const cards: { q: string; a: string }[] = []
  for (const s of o.sections) {
    const w = s.warnings[0]
    if (w) cards.push({ q: cut(s.title, 60) + ' adımında neye dikkat edilir?', a: cut(w.text, 150) })
    else if (s.steps.length >= 2)
      cards.push({ q: cut(s.title, 60) + ' hangi adımlardan oluşur?', a: cut(s.steps.join(', '), 150) })
    if (cards.length >= 5) break
  }
  return { name: cut(o.title, 60), sfx: true, hook: true, scenes, cards }
}

export function toDraftYaml(d: Draft, head = '') {
  const doc = new Document(d)
  // Short rows stay on one line, as in a saved project (yaml.ts).
  d.scenes.forEach((_, i) => {
    const camera = doc.getIn(['scenes', i, 'diagram', 'camera'], true)
    if (isMap(camera)) camera.flow = true
    for (const path of [
      ['events'],
      ['diagram', 'nodes'],
      ['diagram', 'edges'],
      ['diagram', 'traffic'],
    ]) {
      const n = doc.getIn(['scenes', i, ...path], true)
      if (!isSeq(n)) continue
      for (const item of n.items) if (isMap(item) && !item.has('list')) item.flow = true
    }
  })
  const cards = doc.get('cards', true)
  if (isSeq(cards)) for (const c of cards.items) if (isMap(c)) c.flow = true
  return head + doc.toString({ lineWidth: 0 })
}
export function report(o: Outline, d: Draft) {
  const seconds = d.scenes.reduce((t, s) => t + (s.seconds as number), 0)
  return {
    sections: o.sections.length,
    commands: o.sections.reduce((n, s) => n + s.shell.filter((l) => l.line === 'cmd').length, 0),
    steps: o.sections.reduce((n, s) => n + s.steps.length, 0),
    warnings: o.sections.reduce((n, s) => n + s.warnings.length, 0),
    code: o.sections.reduce((n, s) => n + s.code, 0),
    seconds,
    // Below or above the 3–5 minute target that suits a full explainer.
    pace: seconds < target.min ? 'short' : seconds > target.max ? 'long' : 'ok',
  } as const
}
