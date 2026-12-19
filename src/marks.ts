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
}
export const eventStates = { slow: '… yavaş', fail: '✕ hata', ok: '✓ tamam', none: 'Normal' } as const
export type EventStateName = keyof typeof eventStates
const id = z.string().min(1).max(40)
export const markSchema = z
  .object({
    id,
    t: z.number().min(0).max(600),
    type: z.enum(Object.keys(markTypes) as [MarkType, ...MarkType[]]),
    // focus, state, note: the node. A focus without a node clears the focus.
    node: id.optional(),
    // send: the edge, in either direction.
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
    // note: the pinned text; send: a short tag on the moving dot; count: the counter's name.
    text: z.string().max(40).optional(),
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
    if (m.type === 'note') need(!!m.node, 'Not için düğüm gerekli')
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
export type Note = { node: string; text: string; alpha: number }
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
  frozen: boolean
}
const fade = 0.35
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
  const notes = new Map<string, { text: string; t: number }>()
  const counts = new Map<string, { value: number; from: number; t: number }>()
  const sends: Send[] = []
  for (const m of marks) {
    const since = now - m.t
    if (m.type === 'focus') focus = m.node ? { node: m.node, alpha: ease(since / fade) } : null
    else if (m.type === 'state') states[m.node!] = m.state as EventStateName
    else if (m.type === 'step')
      (steps[m.node!] ??= []).push({ row: m.row!, state: m.state as RowState })
    else if (m.type === 'note') {
      if (m.text?.trim()) notes.set(m.node!, { text: m.text.trim(), t: m.t })
      else notes.delete(m.node!)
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
    notes: [...notes].map(([node, n]) => ({ node, text: n.text, alpha: ease((now - n.t) / fade) })),
    counts: [...counts].map(([label, c]) => ({
      label,
      value: c.value,
      // The number rolls to its new value in 0.6 s.
      shown: Math.round(c.from + (c.value - c.from) * ease((now - c.t) / 0.6)),
    })),
    frozen: held !== null,
  }
}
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
    if (
      m.type === 'send' &&
      !d.edges.some((e) => (e.from === m.from && e.to === m.to) || (e.from === m.to && e.to === m.from))
    )
      out.push('Veri akışı · ' + m.from + ' → ' + m.to + ' bağlantısı yok')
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
