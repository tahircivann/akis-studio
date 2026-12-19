import { z } from 'zod'
import { rowStates, type RowState } from './diagram.ts'

// Narrator cues for the diagram, in seconds from the start of the scene.
// The first five tell the built-in request story; the rest are general events that point at
// any node or edge, so a multi-step operation can be told step by step. A camera event frames a
// node, or the whole diagram again without one (camera.ts).
export const legacyTypes = {
  request: 'İstek',
  timeout: 'Zaman aşımı',
  retry: 'Tekrar',
  success: 'Başarılı yanıt',
  hold: 'Dondur',
} as const
export const eventTypes = {
  focus: 'Odak',
  send: 'Veri akışı',
  state: 'Durum',
  note: 'Not',
  count: 'Sayaç',
  step: 'Adım',
  camera: 'Kamera',
  term: 'Terminal',
} as const
export const markTypes = { ...legacyTypes, ...eventTypes } as const
export type MarkType = keyof typeof markTypes
export type EventType = keyof typeof eventTypes
export const isEvent = (type: MarkType): type is EventType => type in eventTypes
// How each request-story mark reads in the general vocabulary.
export const legacyAs: Record<keyof typeof legacyTypes, string> = {
  request: 'Veri akışı · rota boyunca ileri, 1. deneme',
  timeout: 'Durum · son adım hata, sayaç: bekleme süresi',
  retry: 'Veri akışı · rota boyunca ileri, deneme +1',
  success: 'Veri akışı · rota boyunca geri, durum tamam',
  hold: 'Ekranı bir sonraki işarete kadar dondurur',
}
export const markKeys: Record<string, MarkType> = {
  '1': 'request',
  '2': 'timeout',
  '3': 'retry',
  '4': 'success',
  '5': 'hold',
  '6': 'focus',
  '7': 'send',
  '8': 'state',
  '9': 'note',
  '0': 'count',
  k: 'camera',
  t: 'term',
}
export const eventStates = { slow: '… yavaş', fail: '✕ hata', ok: '✓ tamam', none: 'Normal' } as const
export type EventStateName = keyof typeof eventStates
// Terminal lines: a typed command, its output, a question with the typed answer, the exit code.
export const termLines = { cmd: 'Komut', out: 'Çıktı', ask: 'Onay istemi', exit: 'Çıkış kodu' } as const
export type TermLine = keyof typeof termLines
// A note says what kind of remark it is with a symbol as well as a colour.
export const noteTones = { info: 'ℹ Bilgi', warn: '⚠ Uyarı', danger: '⛔ Tehlike' } as const
export type NoteTone = keyof typeof noteTones
export const textLimits = { note: 80, term: 120, reply: 60, other: 40 }
const id = z.string().min(1).max(40)
export const markSchema = z
  .object({
    id,
    t: z.number().min(0).max(600),
    type: z.enum(Object.keys(markTypes) as [MarkType, ...MarkType[]]),
    // focus, state, note: the node. A focus without a node clears the focus.
    node: id.optional(),
    // send: the edge, in either direction. note: the edge it is pinned to, instead of a node.
    from: id.optional(),
    to: id.optional(),
    // state: a node state; step: a list row state (diagram.ts rowStates).
    state: z
      .enum([...new Set([...Object.keys(eventStates), ...rowStates])] as unknown as [
        EventStateName | RowState,
        ...(EventStateName | RowState)[],
      ])
      .optional(),
    // step: the list row, counted from 1.
    row: z.number().int().min(1).max(12).optional(),
    // note: the pinned text; send: a short tag on the moving dot; count: the counter's name;
    // term: the line itself.
    text: z.string().max(textLimits.term).optional(),
    // note: info, warning or danger.
    tone: z.enum(Object.keys(noteTones) as [NoteTone, ...NoteTone[]]).optional(),
    // term: what kind of line, the answer typed at a question, and whether it is typed out.
    line: z.enum(Object.keys(termLines) as [TermLine, ...TermLine[]]).optional(),
    reply: z.string().max(textLimits.reply).optional(),
    typed: z.boolean().optional(),
    value: z.number().int().min(-1e9).max(1e9).optional(),
    // camera: how close, 1 (the whole diagram) to 2.5.
    zoom: z.number().min(1).max(2.5).optional(),
  })
  .superRefine((m, ctx) => {
    const need = (ok: boolean, message: string) => ok || ctx.addIssue({ code: 'custom', message })
    if (m.type === 'send') need(!!m.from && !!m.to, 'Veri akışı için başlangıç ve bitiş düğümü gerekli')
    if (m.type === 'state')
      need(!!m.node && !!m.state && m.state in eventStates, 'Durum için düğüm ve durum gerekli')
    if (m.type === 'step')
      need(
        !!m.node && !!m.row && rowStates.includes(m.state as RowState),
        'Adım için düğüm, satır ve satır durumu gerekli',
      )
    if (m.type === 'note') {
      need(!!m.node || (!!m.from && !!m.to), 'Not için düğüm ya da bağlantı gerekli')
      need((m.text?.length ?? 0) <= textLimits.note, 'Not en çok ' + textLimits.note + ' karakter')
    }
    if ((m.type === 'send' || m.type === 'count') && (m.text?.length ?? 0) > textLimits.other)
      need(false, 'Metin en çok ' + textLimits.other + ' karakter')
    if (m.type === 'term') {
      need(!!m.line, 'Terminal satırının türü gerekli')
      need(m.line !== 'exit' || m.value !== undefined, 'Çıkış kodu için değer gerekli')
      need(m.line === 'exit' || !!m.text?.trim(), 'Terminal satırı için metin gerekli')
    }
    if (m.type === 'count')
      need(!!m.text?.trim() && m.value !== undefined, 'Sayaç için ad ve değer gerekli')
  })
export type Mark = z.infer<typeof markSchema>
export const travel = 0.95
const round = (n: number) => Math.round(n * 1000) / 1000
export const sortMarks = (marks: Mark[]) =>
  marks.slice().sort((a, b) => a.t - b.t || a.id.localeCompare(b.id))

// Same rules as captions: keep marks that stay inside the clipped range, shifted to its start.
export function clipMarks(marks: Mark[] | undefined, shift: number, length: number) {
  return marks?.map((m) => ({ ...m, t: round(m.t - shift) })).filter((m) => m.t >= 0 && m.t < length)
}
export function shiftMarks(marks: Mark[] | undefined, from: number, delta: number) {
  return marks?.map((m) => (m.t >= from ? { ...m, t: round(Math.max(0, m.t + delta)) } : m))
}

// The example scenario: attempts at 0, 1, 3 and 7 seconds, the fourth one succeeds.
export function backoffMarks(): Mark[] {
  return [
    ['request', 0],
    ['timeout', 0.95],
    ['retry', 1],
    ['timeout', 1.95],
    ['retry', 3],
    ['timeout', 3.95],
    ['retry', 7],
    ['success', 7.95],
  ].map(([type, t], i) => ({ id: 'm' + i, type: type as MarkType, t: t as number }))
}

export type Tone = 'idle' | 'busy' | 'fail' | 'ok'
export type DiagramState = {
  // Request position along the whole path, 0..1. Null while nothing travels.
  pulse: number | null
  returning: boolean
  label: string
  tone: Tone
  attempt: number
  frozen: boolean
}
const idle: DiagramState = {
  pulse: null,
  returning: false,
  label: '',
  tone: 'idle',
  attempt: 0,
  frozen: false,
}

// A pure function of the marks and the time, so preview, export and both aspect ratios agree.
export function diagramState(input: Mark[] | undefined, time: number): DiagramState {
  const marks = sortMarks((input ?? []).filter((m) => !isEvent(m.type)))
  const hold = marks.find((m) => m.type === 'hold' && m.t <= time)
  if (hold) {
    const next = marks.find((m) => m.t > hold.t && m.type !== 'hold')
    if (!next || time < next.t)
      return {
        ...diagramState(
          marks.filter((m) => m !== hold),
          hold.t,
        ),
        frozen: true,
      }
  }
  let state = idle,
    attempt = 0
  for (const [i, m] of marks.entries()) {
    if (m.t > time) break
    if (m.type === 'hold') continue
    const since = time - m.t,
      next = marks.slice(i + 1).find((n) => n.type !== 'hold')
    if (m.type === 'request' || m.type === 'retry') {
      attempt = m.type === 'request' ? 1 : attempt + 1
      const moving = since < travel
      state = {
        pulse: moving ? since / travel : null,
        returning: false,
        attempt,
        tone: 'busy',
        frozen: false,
        label: attempt + '. deneme   ·   ' + (moving ? 'İstek gidiyor' : 'Yanıt bekleniyor'),
      }
    } else if (m.type === 'timeout') {
      const wait = next && (next.type === 'retry' || next.type === 'request') ? next.t - time : null
      state = {
        pulse: null,
        returning: false,
        attempt,
        tone: 'fail',
        frozen: false,
        label:
          (attempt || 1) +
          '. deneme   ·   Zaman aşımı' +
          (wait !== null
            ? '   ·   ' + Math.max(0, Math.ceil(wait * 10) / 10).toFixed(1) + ' sn bekle'
            : ''),
      }
    } else {
      const moving = since < travel
      state = {
        pulse: moving ? 1 - since / travel : null,
        returning: moving,
        attempt,
        tone: 'ok',
        frozen: false,
        label: (attempt || 1) + '. deneme   ·   200 OK',
      }
    }
  }
  return state
}
// Index of the first frame at 30 fps that shows a mark.
export const firstFrame = (t: number, fps = 30) => Math.ceil(round(t * fps) - 1e-6)

// ---- General events ----
// A note is pinned to a node, or to an edge when node is empty.
export type Note = {
  node: string
  edge: { from: string; to: string } | null
  text: string
  tone: NoteTone
  alpha: number
}
// A terminal line as far as it has appeared: shown and replyShown count typed characters.
export type Term = {
  line: TermLine
  text: string
  reply: string
  value: number
  shown: number
  replyShown: number
  alpha: number
}
export type Send = { from: string; to: string; u: number; text: string }
export type Count = { label: string; value: number; shown: number }
export type EventState = {
  focus: { node: string; alpha: number } | null
  // Step events per node, in order; diagram.ts listState turns them into row states.
  steps: Record<string, { row: number; state: RowState }[]>
  sends: Send[]
  states: Record<string, EventStateName>
  notes: Note[]
  counts: Count[]
  term: Term[]
  // Where the blinking cursor is: after the last line, on a new prompt, or nowhere.
  cursor: 'end' | 'prompt' | null
  frozen: boolean
}
const fade = 0.35
// Typing: at least 30 characters a second, and no line takes longer than 1.2 s. An answer to a
// question starts half a second after it.
export const typing = { rate: 30, longest: 1.2, think: 0.5 }
export const typedCount = (text: string, since: number) =>
  since <= 0
    ? 0
    : Math.min(text.length, Math.floor(since * Math.max(typing.rate, text.length / typing.longest)))
export const noteKey = (m: { node?: string; from?: string; to?: string }) =>
  m.node ?? (m.from ?? '') + '>' + (m.to ?? '')
const ease = (x: number) => {
  const v = Math.max(0, Math.min(1, x))
  return v * v * (3 - 2 * v)
}
// A hold freezes the screen at its own time until the next mark that is not a hold.
export function heldTime(marks: Mark[], time: number): number | null {
  const sorted = sortMarks(marks)
  let held: number | null = null
  for (const m of sorted) {
    if (m.t > time) break
    held = m.type === 'hold' ? (held ?? m.t) : null
  }
  return held
}
// A pure function of the events and the time, so preview, export and both aspects agree.
export function eventState(input: Mark[] | undefined, time: number): EventState {
  const all = input ?? []
  const held = heldTime(all, time)
  const now = held ?? time
  const marks = sortMarks(all).filter((m) => isEvent(m.type) && m.t <= now)
  let focus: EventState['focus'] = null
  const states: Record<string, EventStateName> = {}
  const steps: Record<string, { row: number; state: RowState }[]> = {}
  const notes = new Map<string, { text: string; t: number; tone: NoteTone; edge: Note['edge'] }>()
  const term: Term[] = []
  const counts = new Map<string, { value: number; from: number; t: number }>()
  const sends: Send[] = []
  for (const m of marks) {
    const since = now - m.t
    if (m.type === 'focus') focus = m.node ? { node: m.node, alpha: ease(since / fade) } : null
    else if (m.type === 'state') states[m.node!] = m.state as EventStateName
    else if (m.type === 'step')
      (steps[m.node!] ??= []).push({ row: m.row!, state: m.state as RowState })
    else if (m.type === 'note') {
      const key = noteKey(m)
      if (m.text?.trim())
        notes.set(key, {
          text: m.text.trim(),
          t: m.t,
          tone: m.tone ?? 'warn',
          edge: m.node ? null : { from: m.from!, to: m.to! },
        })
      else notes.delete(key)
    } else if (m.type === 'term') {
      const text = m.line === 'exit' ? '' : (m.text ?? '')
      const reply = m.line === 'ask' ? (m.reply ?? '') : ''
      const typed = m.typed !== false
      term.push({
        line: m.line!,
        text,
        reply,
        value: m.value ?? 0,
        shown: m.line === 'cmd' && typed ? typedCount(text, since) : text.length,
        replyShown: !reply ? 0 : typed ? typedCount(reply, since - typing.think) : reply.length,
        alpha: m.line === 'cmd' && typed ? 1 : ease(since / 0.2),
      })
    } else if (m.type === 'count') {
      const label = m.text!.trim()
      const before = counts.get(label)
      counts.set(label, { value: m.value!, from: before?.value ?? 0, t: m.t })
    } else if (m.type === 'send' && since < travel)
      sends.push({ from: m.from!, to: m.to!, u: since / travel, text: m.text?.trim() ?? '' })
  }
  return {
    focus,
    steps,
    sends,
    states,
    notes: [...notes].map(([key, n]) => ({
      node: n.edge ? '' : key,
      edge: n.edge,
      text: n.text,
      tone: n.tone,
      alpha: ease((now - n.t) / fade),
    })),
    term,
    // Before the first line, a terminal scene shows an empty prompt waiting for input.
    cursor: !term.length
      ? all.some((m) => m.type === 'term')
        ? 'prompt'
        : null
      : ['cmd', 'ask'].includes(term.at(-1)!.line)
        ? 'end'
        : term.at(-1)!.line === 'exit'
          ? 'prompt'
          : null,
    counts: [...counts].map(([label, c]) => ({
      label,
      value: c.value,
      // The number rolls to its new value in 0.6 s.
      shown: Math.round(c.from + (c.value - c.from) * ease((now - c.t) / 0.6)),
    })),
    frozen: held !== null,
  }
}
export const sceneHasTerminal = (marks: Mark[] | undefined) => !!marks?.some((m) => m.type === 'term')
export const hasEvents = (marks: Mark[] | undefined) => !!marks?.some((m) => isEvent(m.type))
export const hasLegacy = (marks: Mark[] | undefined) =>
  !!marks?.some((m) => !isEvent(m.type) && m.type !== 'hold')

type Graph = {
  nodes: { id: string; list?: { rows: string[] } }[]
  edges: { from: string; to: string }[]
}
// Shortcut keys add a sensible next event: the next node, the next edge, the focused node.
export function nextEvent(type: MarkType, marks: Mark[], d: Graph, t: number, newId: string): Mark {
  const m: Mark = { id: newId, type, t }
  // A command, then its output, then the next command. A terminal needs no diagram.
  if (type === 'term') {
    const prev = sortMarks(marks)
      .filter((k) => k.t <= t && k.type === 'term')
      .pop()
    return prev?.line === 'cmd'
      ? { ...m, line: 'out', text: 'Çıktı' }
      : { ...m, line: 'cmd', text: 'komut' }
  }
  if (!isEvent(type) || !d.nodes.length) return m
  const before = sortMarks(marks).filter((k) => k.t <= t)
  const last = (k: MarkType) => before.filter((x) => x.type === k).pop()
  const focused = [...before]
    .reverse()
    .find((x) => x.type === 'focus' || x.type === 'state' || x.type === 'note')?.node
  const at = (nodeId?: string) =>
    Math.max(
      -1,
      d.nodes.findIndex((n) => n.id === nodeId),
    )
  if (type === 'focus')
    return { ...m, node: d.nodes[(at(last('focus')?.node) + 1) % d.nodes.length].id }
  if (type === 'send') {
    if (!d.edges.length) return { ...m, type: 'focus', node: d.nodes[0].id }
    const prev = last('send')
    const i = prev ? d.edges.findIndex((e) => e.from === prev.from && e.to === prev.to) : -1
    const e = d.edges[(i + 1) % d.edges.length]
    return { ...m, from: e.from, to: e.to }
  }
  if (type === 'step') {
    // Finish the running row, else start the next one, on the last listed node.
    const listed = d.nodes.filter((n) => n.list)
    if (!listed.length) return { ...m, type: 'focus', node: d.nodes[0].id }
    const prev = last('step')
    const node = listed.find((n) => n.id === prev?.node) ?? listed[0]
    if (prev && prev.node === node.id && prev.state === 'run')
      return { ...m, node: node.id, row: prev.row, state: 'done' }
    const row = prev && prev.node === node.id ? prev.row! + 1 : 1
    return row > node.list!.rows.length
      ? { ...m, node: node.id, row: node.list!.rows.length, state: 'done' }
      : { ...m, node: node.id, row, state: 'run' }
  }
  const node = focused ?? d.nodes[0].id
  // The camera alternates: in on the node in focus, then back out to the whole diagram.
  if (type === 'camera') return last('camera')?.node ? m : { ...m, node, zoom: 1.6 }
  if (type === 'state') return { ...m, node, state: 'ok' }
  if (type === 'note') return { ...m, node, text: 'Not' }
  const prev = last('count')
  return { ...m, text: prev?.text ?? 'Sayaç', value: (prev?.value ?? 0) + 1 }
}
// Events that point at nodes or edges the diagram does not have.
export function eventIssues(marks: Mark[] | undefined, d: Graph): string[] {
  const ids = new Set(d.nodes.map((n) => n.id))
  const out: string[] = []
  for (const m of marks ?? []) {
    if (!isEvent(m.type)) continue
    if (m.node && !ids.has(m.node)) out.push(markTypes[m.type] + ' · "' + m.node + '" düğümü yok')
    else if (m.type === 'step') {
      const rows = d.nodes.find((n) => n.id === m.node)?.list?.rows.length ?? 0
      if (!rows) out.push('Adım · "' + m.node + '" düğümünde liste yok')
      else if (m.row! > rows) out.push('Adım · "' + m.node + '" listesinde ' + m.row + '. satır yok')
    }
    const edge = () =>
      d.edges.some((e) => (e.from === m.from && e.to === m.to) || (e.from === m.to && e.to === m.from))
    if (m.type === 'send' && !edge())
      out.push('Veri akışı · ' + m.from + ' → ' + m.to + ' bağlantısı yok')
    if (m.type === 'note' && !m.node && !edge())
      out.push('Not · ' + m.from + ' → ' + m.to + ' bağlantısı yok')
  }
  return out
}
// An editable starting point built from the scene's own diagram: look at each node in turn,
// send data along each edge, mark the last node done and count the steps.
export function walkthrough(d: Graph, seconds: number, newId: () => string): Mark[] {
  if (!d.nodes.length) return []
  const steps = Math.max(1, d.edges.length)
  const gap = Math.max(1.1, Math.min(3, (seconds - 1.5) / (steps + 1)))
  const out: Mark[] = [{ id: newId(), type: 'focus', t: 0.3, node: d.edges[0]?.from ?? d.nodes[0].id }]
  d.edges.forEach((e, i) => {
    const t = Math.round((0.6 + gap * i) * 10) / 10
    if (t > seconds - 1) return
    out.push({ id: newId(), type: 'send', t, from: e.from, to: e.to })
    out.push({ id: newId(), type: 'focus', t: Math.round((t + travel) * 10) / 10, node: e.to })
    out.push({
      id: newId(),
      type: 'count',
      t: Math.round((t + travel) * 10) / 10,
      text: 'Adım',
      value: i + 1,
    })
    // A list at the far end is worked through row by row before the next edge.
    const rows = d.nodes.find((n) => n.id === e.to)?.list?.rows.length ?? 0
    const each = Math.min(0.3, (gap - travel - 0.2) / Math.max(1, rows))
    for (let r = 1; r <= rows && each > 0.05; r++) {
      const at = Math.round((t + travel + 0.1 + (r - 1) * each) * 100) / 100
      out.push({ id: newId(), type: 'step', t: at, node: e.to, row: r, state: 'run' })
      out.push({
        id: newId(),
        type: 'step',
        t: Math.round((at + each * 0.6) * 100) / 100,
        node: e.to,
        row: r,
        state: 'done',
      })
    }
  })
  const end = Math.round(Math.min(seconds - 0.5, 0.6 + gap * steps) * 10) / 10
  const last = d.edges.length ? d.edges[Math.min(d.edges.length, steps) - 1].to : d.nodes[0].id
  out.push({ id: newId(), type: 'state', t: end, node: last, state: 'ok' })
  out.push({ id: newId(), type: 'note', t: end, node: last, text: 'Bitti, doğrula' })
  out.push({ id: newId(), type: 'focus', t: Math.min(seconds - 0.1, end + 0.6) })
  return out.filter((m) => m.t < seconds)
}

// The ledger example: four warehouse tables done one by one, then the database transaction
// fails on its third table and its first two roll back.
export function ledgerMarks(): Mark[] {
  const out: Mark[] = []
  let t = 0.2
  const step = (node: string, row: number, state: RowState) =>
    out.push({
      id: 'l' + String(out.length).padStart(2, '0'),
      type: 'step',
      t: Math.round(t * 100) / 100,
      node,
      row,
      state,
    })
  for (let r = 1; r <= 4; r++) {
    step('warehouse', r, 'run')
    t += 0.15
    step('warehouse', r, 'done')
    t += 0.1
  }
  for (let r = 1; r <= 3; r++) {
    step('db', r, 'run')
    t += 0.15
    step('db', r, r === 3 ? 'fail' : 'done')
    t += 0.1
  }
  return out
}
