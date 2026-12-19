// A scene diagram as data: nodes, edges and an optional portrait layout. The 17 scene
// kinds are presets of this schema, so a new topic needs a definition, not renderer code.
// Events over time are the narrator marks (marks.ts); the camera is described here.
import { z } from 'zod'
import type { Kind } from './model.ts'

export const items = [
  'laptop',
  'rack',
  'data',
  'redis',
  'queue',
  'load',
  'worker',
  'user',
  'lock',
  'clock',
  'terminal',
  'file',
  'cloud',
] as const
export type Item = (typeof items)[number]
export const itemNames: Record<Item, string> = {
  laptop: 'İstemci',
  rack: 'API sunucusu',
  data: 'Veritabanı',
  redis: 'Önbellek',
  queue: 'Kuyruk',
  load: 'Yük dengeleyici',
  worker: 'İşçi',
  user: 'Kullanıcı',
  lock: 'Kilit',
  clock: 'Saat',
  terminal: 'Terminal',
  file: 'Dosya',
  cloud: 'Bulut',
}
// A node's health. Normal needs no field; slow and failed nodes change colour and get a symbol.
export const states = ['slow', 'fail', 'ok'] as const
export type NodeState = (typeof states)[number]
export const stateNames: Record<NodeState, string> = {
  slow: '… yavaş',
  fail: '✕ hata',
  ok: '✓ tamam',
}
// Colours come from the channel palette only, so every diagram stays on-brand.
export const palette = {
  blue: '#439cff',
  purple: '#a382ff',
  green: '#38e7b5',
  red: '#ff605e',
  amber: '#ffba50',
} as const
export type Hue = keyof typeof palette
const hues = Object.keys(palette) as [Hue, ...Hue[]]

export const limits = {
  nodes: 40,
  edges: 80,
  label: 32,
  edgeLabel: 28,
  groups: 12,
  flows: 8,
  packets: 5000,
  total: 10000,
}
const id = z.string().regex(/^[a-z0-9_-]{1,24}$/)
const placed = { x: z.number().min(0).max(1600), y: z.number().min(0).max(900) }
// A list inside a node, such as tables or steps. Rows move on with step events (marks.ts).
export const rowStates = ['wait', 'run', 'done', 'fail', 'undo'] as const
export type RowState = (typeof rowStates)[number]
export const rowNames: Record<RowState, string> = {
  wait: '○ bekliyor',
  run: '… sürüyor',
  done: '✓ bitti',
  fail: '✕ hata',
  undo: '↺ geri alındı',
}
export const rowIcons: Record<RowState, string> = {
  wait: '○',
  run: '…',
  done: '✓',
  fail: '✕',
  undo: '↺',
}
const rowNo = z.number().int().min(1).max(12)
export const listSchema = z
  .object({
    title: z.string().trim().min(1).max(28).optional(),
    rows: z.array(z.string().trim().min(1).max(32)).min(1).max(12),
    // Rows from..to (1-based) commit together: an error inside rolls all of them back.
    tx: z
      .object({ from: rowNo, to: rowNo, label: z.string().trim().min(1).max(28).optional() })
      .optional(),
    side: z.enum(['right', 'left', 'below']).optional(),
  })
  .superRefine((l, ctx) => {
    if (l.tx && (l.tx.from > l.tx.to || l.tx.to > l.rows.length))
      ctx.addIssue({ code: 'custom', message: 'Transaction satırları listenin içinde olmalı' })
  })
export type List = z.infer<typeof listSchema>
export const nodeSchema = z.object({
  id,
  item: z.enum(items),
  hue: z.enum(hues),
  ...placed,
  scale: z.number().min(0.3).max(2),
  label: z.string().trim().min(1).max(limits.label),
  faded: z.boolean().optional(),
  state: z.enum(states).optional(),
  list: listSchema.optional(),
})
export const edgeSchema = z.object({
  from: id,
  to: id,
  blocked: z.boolean().optional(),
  // A short note on the edge, such as the network path or the identity used.
  label: z.string().trim().min(1).max(limits.edgeLabel).optional(),
})
// A boundary around nodes, such as a local machine or a cloud project. A group may sit
// inside one other group, so nesting stops at two levels.
export const groupSchema = z.object({
  id,
  label: z.string().trim().min(1).max(limits.edgeLabel),
  hue: z.enum(hues),
  nodes: z.array(id).max(limits.nodes),
  parent: id.optional(),
})
const portraitSchema = z.object({
  x: z.number().min(0).max(900),
  y: z.number().min(0).max(1600),
  scale: z.number().min(0.3).max(2),
})
// A group of identical requests along a route. Packet timing comes from a seeded hash,
// so the same definition always gives the same frames.
export const flowSchema = z.object({
  route: z.array(id).min(2).max(8),
  count: z.number().int().min(1).max(limits.packets),
  // Requests start between start and start + spread seconds. Spread 0 means all at once.
  start: z.number().min(0).max(600),
  spread: z.number().min(0).max(600),
  // Seconds to cross one edge.
  hop: z.number().min(0.1).max(10),
  fail: z.object({ at: id, share: z.number().min(0).max(1) }).optional(),
  // Failed requests try again after `after` seconds plus up to `jitter` random seconds.
  retry: z
    .object({
      after: z.number().min(0).max(60),
      jitter: z.number().min(0).max(60),
      max: z.number().int().min(1).max(6),
    })
    .optional(),
  hue: z.enum(hues).optional(),
})
export type Flow = z.infer<typeof flowSchema>
export const diagramSchema = z
  .object({
    v: z.literal(1),
    nodes: z.array(nodeSchema).max(limits.nodes),
    edges: z.array(edgeSchema).max(limits.edges),
    // Optional hand-placed 9:16 positions, one per node. Without it the layout is derived.
    portrait: z.array(portraitSchema).max(limits.nodes).optional(),
    // breathe: a slow zoom in and out over the scene, off for still diagrams.
    // follow: focus events and code-line links also move the camera (camera.ts).
    // cut: camera moves jump instead of gliding, as they do for viewers who reduce motion.
    camera: z
      .object({
        breathe: z.boolean().optional(),
        follow: z.boolean().optional(),
        cut: z.boolean().optional(),
      })
      .optional(),
    // Many requests at once, generated as events (traffic.ts).
    traffic: z.array(flowSchema).max(limits.flows).optional(),
    groups: z.array(groupSchema).max(limits.groups).optional(),
  })
  .superRefine((d, ctx) => {
    const ids = new Set<string>()
    for (const n of d.nodes) {
      if (ids.has(n.id))
        ctx.addIssue({ code: 'custom', message: 'Aynı düğüm kimliği iki kez: ' + n.id })
      ids.add(n.id)
    }
    for (const e of d.edges) {
      if (!ids.has(e.from) || !ids.has(e.to))
        ctx.addIssue({
          code: 'custom',
          message: 'Bağlantı olmayan bir düğüme gidiyor: ' + e.from + ' → ' + e.to,
        })
      if (e.from === e.to)
        ctx.addIssue({ code: 'custom', message: 'Düğüm kendine bağlanamaz: ' + e.from })
    }
    const linked = new Set(d.edges.flatMap((e) => [e.from + '>' + e.to, e.to + '>' + e.from]))
    let total = 0
    for (const [i, f] of (d.traffic ?? []).entries()) {
      total += f.count * (f.retry?.max ?? 0) + f.count
      for (const [k, v] of f.route.entries()) {
        if (!ids.has(v))
          ctx.addIssue({
            code: 'custom',
            message: 'Trafik ' + (i + 1) + ' olmayan düğümden geçiyor: ' + v,
          })
        else if (k && !linked.has(f.route[k - 1] + '>' + v))
          ctx.addIssue({
            code: 'custom',
            message:
              'Trafik ' +
              (i + 1) +
              ' bağlantısı olmayan iki düğüm arasında: ' +
              f.route[k - 1] +
              ' → ' +
              v,
          })
      }
      if (f.fail && f.route.indexOf(f.fail.at) < 1)
        ctx.addIssue({
          code: 'custom',
          message: 'Trafik ' + (i + 1) + ' hata noktası rotada değil: ' + f.fail.at,
        })
    }
    const groups = new Map((d.groups ?? []).map((g) => [g.id, g]))
    const owner = new Map<string, string>()
    for (const g of d.groups ?? []) {
      if (groups.get(g.id) !== g)
        ctx.addIssue({ code: 'custom', message: 'Aynı alan kimliği iki kez: ' + g.id })
      for (const v of g.nodes) {
        if (!ids.has(v))
          ctx.addIssue({
            code: 'custom',
            message: 'Alan "' + g.label + '" olmayan düğüm içeriyor: ' + v,
          })
        if (owner.has(v)) ctx.addIssue({ code: 'custom', message: 'Düğüm iki alanda birden: ' + v })
        owner.set(v, g.id)
      }
      const parent = g.parent ? groups.get(g.parent) : undefined
      if (g.parent && (!parent || g.parent === g.id))
        ctx.addIssue({
          code: 'custom',
          message: 'Alan "' + g.label + '" olmayan bir alanın içinde: ' + g.parent,
        })
      else if (parent?.parent)
        ctx.addIssue({
          code: 'custom',
          message: 'Alanlar en çok iki seviye iç içe olabilir: ' + g.label,
        })
      if (!g.nodes.length && !(d.groups ?? []).some((c) => c.parent === g.id))
        ctx.addIssue({ code: 'custom', message: 'Alan "' + g.label + '" boş.' })
    }
    if (total > limits.total)
      ctx.addIssue({
        code: 'custom',
        message: 'Trafik en çok ' + limits.total + ' deneme üretebilir, bu tanım ' + total,
      })
    if (d.portrait && d.portrait.length !== d.nodes.length)
      ctx.addIssue({ code: 'custom', message: 'Dikey yerleşim her düğüm için bir konum içermeli.' })
  })
export type Diagram = z.infer<typeof diagramSchema>
export type DiagramNode = Diagram['nodes'][number]

// First readable problem, in Turkish, or '' when the definition is valid.
export function diagramError(value: unknown) {
  const r = diagramSchema.safeParse(value)
  if (r.success) return ''
  const issue = r.error.issues[0]
  return (issue.path.length ? issue.path.join('.') + ' · ' : '') + issue.message
}

type Row = [Item, Hue, number, number, number, string]
const routed = (label: string, hue: Hue): Row[] => [
  ['laptop', 'blue', 285, 510, 0.91, 'İstemci'],
  ['load', hue, 800, 451, 0.94, label],
  ['rack', 'purple', 1315, 510, 0.91, 'API'],
]
const rows: Record<Kind, Row[]> = {
  limit: routed('İstek kotası', 'green'),
  throttled: routed('Kota dolu', 'red'),
  retry: routed('İstek', 'green'),
  backoff: routed('Yeniden dene', 'amber'),
  breaker: routed('Kapalı devre', 'green'),
  open: routed('Açık devre', 'red'),
  flow: [
    ['laptop', 'blue', 300, 548, 1, 'İstemci'],
    ['rack', 'purple', 800, 451, 1.04, 'API Sunucusu'],
    ['data', 'green', 1300, 548, 1, 'Veritabanı'],
  ],
  cache: [
    ['rack', 'purple', 308, 527, 0.95, 'API Sunucusu'],
    ['redis', 'red', 800, 441, 1.08, 'Redis'],
    ['data', 'green', 1292, 527, 0.95, 'Veritabanı'],
  ],
  miss: [
    ['redis', 'red', 300, 548, 1, 'Önbellek'],
    ['rack', 'purple', 800, 451, 1, 'API Sunucusu'],
    ['data', 'amber', 1300, 548, 1, 'Veritabanı'],
  ],
  hit: [
    ['rack', 'purple', 477, 514, 1.23, 'API Sunucusu'],
    ['redis', 'green', 1123, 514, 1.23, 'Önbellek'],
  ],
  cluster: [
    ['laptop', 'blue', 265, 500, 0.94, 'İstemci'],
    ['load', 'green', 755, 500, 1, 'Yük dengeleyici'],
    ['rack', 'purple', 1275, 274, 0.68, 'API 1'],
    ['rack', 'purple', 1275, 670, 0.68, 'API 2'],
  ],
  queue: [
    ['rack', 'purple', 285, 537, 1, 'Üretici'],
    ['queue', 'amber', 800, 440, 1.08, 'Kuyruk'],
    ['rack', 'blue', 1315, 537, 1, 'Tüketici'],
  ],
  db: [
    ['rack', 'purple', 490, 505, 1.2, 'API Sunucusu'],
    ['data', 'green', 1110, 505, 1.2, 'Veritabanı'],
  ],
  api: [['rack', 'purple', 800, 548, 1.54, 'API Sunucusu']],
  redis: [['redis', 'red', 800, 540, 1.6, 'Redis']],
  compare: [
    ['laptop', 'blue', 262, 517, 0.9, 'İstemci'],
    ['rack', 'purple', 717, 517, 0.95, 'API'],
    ['redis', 'red', 1264, 280, 0.7, 'Önbellek'],
    ['data', 'green', 1264, 662, 0.7, 'Veritabanı'],
  ],
  text: [],
}
const blocking: Kind[] = ['open', 'throttled']

// The diagram a scene kind has always drawn. Edge order matters: the narrator-mark route
// follows the first edge and every edge that continues it.
export function preset(kind: Kind): Diagram {
  const nodes: DiagramNode[] = rows[kind].map(([item, hue, x, y, scale, label], i) => ({
    id: 'n' + i,
    item,
    hue,
    x,
    y,
    scale,
    label,
    ...(blocking.includes(kind) && i === 2 ? { faded: true } : {}),
  }))
  const edges = nodes.slice(1).map((b, i) => ({ from: nodes[Math.min(i, 1)].id, to: b.id }))
  if (kind === 'cache') edges[1] = { from: 'n0', to: 'n2' }
  if (kind === 'miss') edges[0] = { from: edges[0].to, to: edges[0].from }
  return {
    v: 1,
    nodes,
    edges: edges.map((e, i) => (blocking.includes(kind) && i === 1 ? { ...e, blocked: true } : e)),
    camera: { breathe: true },
  }
}
export const diagramFor = (scene: { kind: Kind; diagram?: Diagram }) =>
  scene.diagram ?? preset(scene.kind)

// Hand-tuned 9:16 positions for the preset sizes. They keep the published frames unchanged.
const tuned: Record<number, [number, number, number][]> = {
  1: [[450, 880, 1.55]],
  2: [
    [275, 571, 1.06],
    [600, 1050, 1.06],
  ],
  3: [
    [278, 455, 0.84],
    [603, 798, 0.84],
    [278, 1140, 0.84],
  ],
  4: [
    [274, 410, 0.69],
    [605, 680, 0.69],
    [261, 979, 0.66],
    [626, 1097, 0.66],
  ],
}
// Area between the title and the status badge and captions in the 900 × 1600 frame.
export const portraitArea = { left: 150, right: 750, top: 400, bottom: 1230 }
// Only the preset diagrams themselves use the tuned positions; an own diagram with the same
// number of nodes keeps its own layout, turned by a quarter.
const presetShapes = new Set(Object.values(rows).map((r) => r.map((v) => v[2] + ',' + v[3]).join(' ')))
const presetShape = (d: Diagram) => presetShapes.has(d.nodes.map((n) => n.x + ',' + n.y).join(' '))
export const tunedPortrait = (d: Diagram) => !d.portrait && !!tuned[d.nodes.length] && presetShape(d)
export function portraitLayout(d: Diagram): { x: number; y: number; scale: number }[] {
  if (d.portrait) return d.portrait
  const n = d.nodes.length
  if (!n) return []
  if (tunedPortrait(d)) return tuned[n].map(([x, y, scale]) => ({ x, y, scale }))
  // Turn the landscape flow by a quarter: left to right becomes top to bottom.
  const xs = d.nodes.map((v) => v.x),
    ys = d.nodes.map((v) => v.y)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  // Groups need room for their frame and title, so their nodes stay further from the edges.
  const inset = d.groups?.length ? 60 : 0
  const a = { ...portraitArea, left: portraitArea.left + inset, right: portraitArea.right - inset }
  const fit = (v: number, lo: number, hi: number, from: number, to: number) =>
    hi - lo < 1 ? (from + to) / 2 : from + ((v - lo) / (hi - lo)) * (to - from)
  // Smaller nodes when more of them share the column.
  const rowsUsed = new Set(xs.map((v) => Math.round(v / 60))).size
  const shrink = Math.min(1, 3.2 / Math.max(rowsUsed, 1)) * 0.84
  return d.nodes.map((v) => ({
    x: fit(v.y, y0, y1, a.left, a.right),
    y: fit(v.x, x0, x1, a.top, a.bottom),
    scale: Math.max(0.3, Math.min(2, v.scale * shrink)),
  }))
}

// Every part once, with a slow and a failed node: a background job that sends an e-mail.
export function sample(): Diagram {
  const n = (
    id: string,
    item: Item,
    hue: Hue,
    x: number,
    y: number,
    label: string,
    state?: NodeState,
  ): DiagramNode => ({ id, item, hue, x, y, scale: 0.42, label, ...(state ? { state } : {}) })
  return {
    v: 1,
    nodes: [
      n('user', 'user', 'blue', 150, 330, 'Kullanıcı'),
      n('web', 'laptop', 'blue', 150, 640, 'Tarayıcı'),
      n('lb', 'load', 'green', 450, 330, 'Yük dengeleyici'),
      n('api', 'rack', 'purple', 450, 640, 'API'),
      n('lock', 'lock', 'amber', 780, 330, 'Kilit'),
      n('queue', 'queue', 'amber', 780, 640, 'Kuyruk', 'slow'),
      n('clock', 'clock', 'blue', 1110, 330, 'Zamanlayıcı'),
      n('worker', 'worker', 'green', 1110, 640, 'İşçi'),
      n('cache', 'redis', 'red', 1440, 330, 'Önbellek', 'fail'),
      n('db', 'data', 'green', 1440, 640, 'Veritabanı'),
    ],
    edges: [
      { from: 'user', to: 'web' },
      { from: 'web', to: 'lb' },
      { from: 'lb', to: 'api' },
      { from: 'api', to: 'queue' },
      { from: 'api', to: 'lock' },
      { from: 'clock', to: 'worker' },
      { from: 'queue', to: 'worker' },
      { from: 'worker', to: 'db' },
      { from: 'worker', to: 'cache', blocked: true },
    ],
    camera: { breathe: true },
  }
}

// Where node labels land, as the renderer draws them. Width is estimated from the
// character count, so the check runs without a canvas.
export type Box = { label: string; x: number; y: number; w: number; h: number }
type Spot = { x: number; y: number; scale: number }
// Where nodes are drawn. In the tuned 9:16 layouts the first node moves up when a status
// badge is shown, exactly as the renderer does.
export function positions(d: Diagram, vertical: boolean, status = false): Spot[] {
  if (!vertical) return d.nodes.map((n) => ({ x: n.x, y: n.y, scale: n.scale }))
  const at = portraitLayout(d).map((p) => ({ ...p }))
  if (tunedPortrait(d) && status && at[0]) [at[0].y, at[0].scale] = [522, 0.72]
  // A derived layout makes room for the status badge (y ≈ 245–305) the same way: the column
  // is pressed down from the top, so the first part no longer sits under the badge (S43).
  else if (status && !d.portrait && at.some((p) => p.y - 300 * p.scale < 320)) {
    const { top, bottom } = portraitArea
    const k = (bottom - 470) / (bottom - top)
    for (const p of at) p.y = bottom - (bottom - p.y) * k
  }
  return at
}
// Middle of an edge as drawn: the curve through the centre for long left-to-right edges,
// otherwise the straight midpoint (the edge curve is symmetric about it).
export function edgeMid(a: { x: number; y: number }, b: { x: number; y: number }) {
  return b.x - a.x > 920 ? { x: 800, y: 701 } : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}
export const edgeFont = (vertical: boolean) => (vertical ? 28 : 24)
const textBox = (label: string, cx: number, baseline: number, size: number, max: number): Box => {
  const w = Math.min(max, label.length * size * 0.56)
  return { label, x: cx - w / 2, y: baseline - size * 0.8, w, h: size }
}
export function edgeLabelBoxes(d: Diagram, vertical: boolean, status = false): Box[] {
  const at = positions(d, vertical, status)
  const index = new Map(d.nodes.map((n, i) => [n.id, i]))
  const size = edgeFont(vertical)
  return d.edges.flatMap((e) => {
    if (!e.label) return []
    const m = edgeMid(at[index.get(e.from)!], at[index.get(e.to)!])
    const b = textBox(e.label, m.x, m.y + size * 0.35, size, 420)
    // The pill around the text.
    return [{ ...b, x: b.x - 12, y: b.y - 6, w: b.w + 24, h: b.h + 12 }]
  })
}
export type ListBox = Box & { node: number; size: number; rowH: number; head: number; side: string }
export const listFont = (vertical: boolean) => (vertical ? 28 : 22)
// Where each node's list panel sits: beside the node in 16:9, under its label in 9:16.
export function listBoxes(d: Diagram, vertical: boolean, status = false): ListBox[] {
  const at = positions(d, vertical, status)
  const labels = nodeLabelBoxes(d, vertical, status)
  const size = listFont(vertical)
  const rowH = Math.round(size * (vertical ? 1.5 : 1.4))
  const index = new Map(d.nodes.map((n, i) => [n.id, i]))
  const out: ListBox[] = []
  d.nodes.forEach((n, i) => {
    const l = n.list
    if (!l) return
    const p = at[i]
    // Room for the title, and for the transaction tag that sits on the frame's top edge.
    const head = (l.title ? size + 16 : 0) + (l.tx?.from === 1 ? Math.round(size * 0.6) : 0)
    const longest = Math.max(...l.rows.map((r) => r.length), l.title?.length ?? 0)
    const w = Math.round(
      Math.min(vertical ? 560 : 480, Math.max(220, longest * size * 0.56 + size * 1.6 + 36)),
    )
    const h = head + l.rows.length * rowH + 20
    const half = Math.max(150 * p.scale, labels[i].w / 2)
    // Beside the node on the side with no neighbours, so edges do not run through the list.
    const near = d.edges.flatMap((e) =>
      e.from === n.id ? [at[index.get(e.to)!]] : e.to === n.id ? [at[index.get(e.from)!]] : [],
    )
    const free = (sign: number) => !near.some((q) => Math.sign(q.x - p.x) === sign)
    const side =
      l.side ??
      (vertical ? 'below' : free(1) && p.x < 1150 ? 'right' : free(-1) && p.x > 450 ? 'left' : 'below')
    const top = p.y - 270 * p.scale
    const box =
      side === 'below'
        ? { x: p.x - w / 2, y: labels[i].y + labels[i].h + 18 }
        : side === 'right'
          ? { x: p.x + half + 28, y: top }
          : { x: p.x - half - 28 - w, y: top }
    out.push({ label: n.label + ' · liste', ...box, w, h, node: i, size, rowH, head, side })
  })
  return out
}
// Row states from step events. An error inside the transaction rolls back its finished rows;
// rows outside it keep their state.
export function listState(l: List, steps: { row: number; state: RowState }[]): RowState[] {
  const rows: RowState[] = l.rows.map(() => 'wait')
  for (const s of steps) {
    if (s.row < 1 || s.row > rows.length) continue
    rows[s.row - 1] = s.state
    const tx = l.tx
    if (s.state === 'fail' && tx && s.row >= tx.from && s.row <= tx.to)
      for (let r = tx.from; r <= tx.to; r++)
        if (r !== s.row && (rows[r - 1] === 'done' || rows[r - 1] === 'run')) rows[r - 1] = 'undo'
  }
  return rows
}
// Lists that leave the frame, cover another node or cut their rows short.
export function listIssues(d: Diagram, vertical: boolean, status = false): string[] {
  const [W, H] = vertical ? [900, 1600] : [1600, 900]
  const at = positions(d, vertical, status)
  const out: string[] = []
  for (const b of listBoxes(d, vertical, status)) {
    const n = d.nodes[b.node]
    if (b.x < 0 || b.y < 0 || b.x + b.w > W || b.y + b.h > H)
      out.push('"' + n.label + '" listesi karenin dışına taşıyor')
    d.nodes.forEach((m, j) => {
      if (j === b.node) return
      const p = at[j]
      const body = {
        x: p.x - 150 * p.scale,
        y: p.y - 270 * p.scale,
        w: 300 * p.scale,
        h: 350 * p.scale,
      }
      if (body.x < b.x + b.w && b.x < body.x + body.w && body.y < b.y + b.h && b.y < body.y + body.h)
        out.push('"' + n.label + '" listesi "' + m.label + '" düğümünün üstüne biniyor')
    })
    const room = b.w - b.size * 1.6 - 36
    const cut = n.list!.rows.filter((r) => r.length * b.size * 0.56 > room + 1)
    if (cut.length) out.push('"' + n.label + '" listesinde satır sığmıyor · ' + cut[0])
  }
  return out
}
export function labelBoxes(d: Diagram, vertical: boolean, status = false): Box[] {
  return [
    ...nodeLabelBoxes(d, vertical, status),
    ...edgeLabelBoxes(d, vertical, status),
    ...listBoxes(d, vertical, status),
  ]
}
export function nodeLabelBoxes(d: Diagram, vertical: boolean, status = false): Box[] {
  const at = positions(d, vertical, status)
  const tuned = vertical && tunedPortrait(d)
  const nodes = d.nodes.map((n, i) => {
    const p = at[i]
    if (!vertical) return textBox(n.label, n.x, n.y + 134 * n.scale + 34, 33, 1600)
    if (!tuned) return textBox(n.label, p.x, p.y + 150 * p.scale + 30, 37, 260)
    if (d.nodes.length === 1) return textBox(n.label, 450, 1180, 37, 340)
    if (d.nodes.length === 4 && i >= 2) return textBox(n.label, p.x, p.y + 135, 37, 300)
    return textBox(n.label, p.x < 450 ? 661 : 226, p.y - 32, 37, 340)
  })
  return nodes
}

// What a camera shot on node i has to keep in view: the part, its state chip, its label and
// its list. The renderer's focus frame draws the same body rectangle.
export function subjectBox(d: Diagram, i: number, vertical: boolean, status = false): Box {
  const p = positions(d, vertical, status)[i]
  const s = p.scale
  const parts: Box[] = [
    { label: '', x: p.x - 175 * s - 18, y: p.y - 300 * s - 24, w: 350 * s + 36, h: 450 * s + 80 },
  ]
  const label = nodeLabelBoxes(d, vertical, status)[i]
  if (label) parts.push(label)
  const list = listBoxes(d, vertical, status).find((b) => b.node === i)
  if (list) parts.push(list)
  const x = Math.min(...parts.map((b) => b.x)),
    y = Math.min(...parts.map((b) => b.y))
  const pad = 16
  return {
    label: d.nodes[i].label,
    x: x - pad,
    y: y - pad,
    w: Math.max(...parts.map((b) => b.x + b.w)) - x + pad * 2,
    h: Math.max(...parts.map((b) => b.y + b.h)) - y + pad * 2,
  }
}

export type GroupBox = Box & { id: string; hue: Hue; depth: number }
export const groupFont = (vertical: boolean) => (vertical ? 28 : 24)
// Group rectangles, from the nodes they hold, their labels and the groups inside them.
export function groupBoxes(d: Diagram, vertical: boolean, status = false): GroupBox[] {
  const groups = d.groups ?? []
  if (!groups.length) return []
  const at = positions(d, vertical, status)
  const labels = labelBoxes(d, vertical, status)
  const lists = listBoxes(d, vertical, status)
  const index = new Map(d.nodes.map((n, i) => [n.id, i]))
  const pad = 22,
    head = groupFont(vertical) + 22
  const done = new Map<string, GroupBox>()
  const union = (bs: Box[]) => {
    const x = Math.min(...bs.map((b) => b.x)),
      y = Math.min(...bs.map((b) => b.y))
    return {
      x,
      y,
      w: Math.max(...bs.map((b) => b.x + b.w)) - x,
      h: Math.max(...bs.map((b) => b.y + b.h)) - y,
    }
  }
  const build = (g: (typeof groups)[number]): GroupBox => {
    const hit = done.get(g.id)
    if (hit) return hit
    const parts: Box[] = []
    for (const v of g.nodes) {
      const i = index.get(v)
      if (i === undefined) continue
      const { x, y, scale } = at[i]
      const top = d.nodes[i].state ? 300 : 270
      parts.push({
        label: '',
        x: x - 150 * scale,
        y: y - top * scale,
        w: 300 * scale,
        h: (top + 80) * scale,
      })
      parts.push(labels[i])
      const list = lists.find((b) => b.node === i)
      if (list) parts.push(list)
    }
    for (const c of groups) if (c.parent === g.id) parts.push(build(c))
    const u = union(parts)
    const box: GroupBox = {
      id: g.id,
      label: g.label,
      hue: g.hue,
      depth: g.parent ? 1 : 0,
      x: u.x - pad,
      y: u.y - pad - head,
      w: u.w + pad * 2,
      h: u.h + pad * 2 + head,
    }
    done.set(g.id, box)
    return box
  }
  return groups.map(build)
}
// Layout problems with groups, as readable sentences.
export function groupIssues(d: Diagram, vertical: boolean, status = false): string[] {
  const boxes = groupBoxes(d, vertical, status)
  if (!boxes.length) return []
  const [W, H] = vertical ? [900, 1600] : [1600, 900]
  const at = positions(d, vertical, status)
  const out: string[] = []
  const groups = d.groups ?? []
  const inside = (g: string, v: string): boolean => {
    const grp = groups.find((x) => x.id === g)!
    return grp.nodes.includes(v) || groups.some((c) => c.parent === g && inside(c.id, v))
  }
  for (const b of boxes) {
    if (b.x < 0 || b.y < 0 || b.x + b.w > W || b.y + b.h > H)
      out.push('Alan "' + b.label + '" karenin dışına taşıyor')
    d.nodes.forEach((n, i) => {
      const p = at[i]
      if (!inside(b.id, n.id) && p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h)
        out.push('"' + n.label + '" ait olmadığı "' + b.label + '" alanının içinde görünüyor')
    })
  }
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const [p, q] = [boxes[i], boxes[j]]
      const nested = groups[i].parent === q.id || groups[j].parent === p.id
      if (!nested && p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h)
        out.push('Alanlar üst üste biniyor · ' + p.label + ' / ' + q.label)
    }
  return out
}
// Group titles sit in the top-left corner of each group.
export function groupTitleBoxes(d: Diagram, vertical: boolean, status = false): Box[] {
  const size = groupFont(vertical)
  return groupBoxes(d, vertical, status).map((g) => ({
    label: g.label,
    x: g.x + 20,
    y: g.y + 12,
    w: Math.min(g.w - 40, g.label.length * size * 0.56),
    h: size,
  }))
}
export function labelOverlaps(d: Diagram, vertical: boolean, status = false): [string, string][] {
  const b = [...labelBoxes(d, vertical, status), ...groupTitleBoxes(d, vertical, status)]
  const out: [string, string][] = []
  for (let i = 0; i < b.length; i++)
    for (let j = i + 1; j < b.length; j++) {
      const [p, q] = [b[i], b[j]]
      if (p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h)
        out.push([p.label, q.label])
    }
  return out
}

// 1000 requests at once against a database that fails 20 % of the time; failed requests
// retry with growing waits and random jitter.
export function rush(): Diagram {
  const n = (id: string, item: Item, hue: Hue, x: number, label: string): DiagramNode => ({
    id,
    item,
    hue,
    x,
    y: 470,
    scale: 0.62,
    label,
  })
  return {
    v: 1,
    nodes: [
      n('users', 'user', 'blue', 220, 'Kullanıcılar'),
      n('lb', 'load', 'green', 610, 'Yük dengeleyici'),
      n('api', 'rack', 'purple', 1000, 'API'),
      n('db', 'data', 'green', 1390, 'Veritabanı'),
    ],
    edges: [
      { from: 'users', to: 'lb' },
      { from: 'lb', to: 'api' },
      { from: 'api', to: 'db' },
    ],
    // A zig-zag column: each label sits under its node, away from the edges.
    portrait: [
      { x: 300, y: 500, scale: 0.62 },
      { x: 600, y: 720, scale: 0.62 },
      { x: 300, y: 940, scale: 0.62 },
      { x: 600, y: 1160, scale: 0.62 },
    ],
    camera: { breathe: false },
    traffic: [
      {
        route: ['users', 'lb', 'api', 'db'],
        count: 1000,
        start: 0.2,
        spread: 1.5,
        hop: 0.7,
        fail: { at: 'db', share: 0.2 },
        retry: { after: 0.8, jitter: 1.5, max: 2 },
        hue: 'blue',
      },
    ],
  }
}

// A command-line tool on a laptop deletes data in two cloud stores. Groups show where each
// part runs; edge labels show how they connect. Names are generic on purpose.
export function zones(): Diagram {
  const n = (id: string, item: Item, hue: Hue, x: number, y: number, label: string): DiagramNode => ({
    id,
    item,
    hue,
    x,
    y,
    scale: 0.46,
    label,
  })
  return {
    v: 1,
    nodes: [
      n('term', 'terminal', 'blue', 175, 330, 'Terminal'),
      n('tool', 'worker', 'green', 430, 330, 'Silme aracı'),
      n('manifest', 'file', 'amber', 300, 640, 'Manifest'),
      n('iam', 'cloud', 'blue', 860, 360, 'Kimlik'),
      n('warehouse', 'data', 'purple', 1180, 340, 'Analitik depo'),
      n('db', 'data', 'green', 1180, 650, 'Veritabanı'),
      n('guard', 'lock', 'red', 860, 660, 'Üretim kilidi'),
    ],
    edges: [
      { from: 'term', to: 'tool', label: 'komut' },
      { from: 'tool', to: 'manifest', label: 'yazar' },
      { from: 'tool', to: 'iam', label: 'uygulama kimliği' },
      { from: 'iam', to: 'warehouse', label: 'SQL işleri' },
      { from: 'guard', to: 'db', label: 'özel IP · IAM' },
    ],
    groups: [
      { id: 'local', label: 'Yerel makine', hue: 'blue', nodes: ['term', 'tool', 'manifest'] },
      { id: 'cloud', label: 'Bulut projesi', hue: 'purple', nodes: ['iam', 'warehouse', 'guard'] },
      { id: 'private', label: 'Özel ağ', hue: 'green', nodes: ['db'], parent: 'cloud' },
    ],
    // Rows in 9:16: the local machine on top, the cloud project below it.
    portrait: [
      { x: 190, y: 480, scale: 0.42 },
      { x: 450, y: 480, scale: 0.42 },
      { x: 710, y: 480, scale: 0.42 },
      { x: 520, y: 830, scale: 0.42 },
      { x: 190, y: 830, scale: 0.42 },
      { x: 560, y: 1130, scale: 0.42 },
      { x: 190, y: 1130, scale: 0.42 },
    ],
    camera: { breathe: true },
  }
}

// Two stores, two ways to delete: four warehouse tables one by one, nine database tables in one
// transaction. Steps are in marks.ts ledgerMarks; the third database table fails.
export function ledger(): Diagram {
  return {
    v: 1,
    nodes: [
      { id: 'tool', item: 'worker', hue: 'green', x: 270, y: 470, scale: 0.55, label: 'Silme aracı' },
      {
        id: 'warehouse',
        item: 'data',
        hue: 'purple',
        x: 760,
        y: 250,
        scale: 0.5,
        label: 'Analitik depo',
        list: {
          title: 'Tablo tablo',
          rows: ['olaylar', 'oturumlar', 'özellik_anlık', 'günlük_özet'],
          side: 'right',
        },
      },
      {
        id: 'db',
        item: 'data',
        hue: 'green',
        x: 760,
        y: 560,
        scale: 0.5,
        label: 'Veritabanı',
        list: {
          title: 'Tek transaction',
          rows: [
            'kullanıcı_özellik',
            'özellik_geçmişi',
            'segment_üyeliği',
            'tercih',
            'bildirim_ayarı',
            'etiket',
            'not',
            'dışa_aktarım',
            'denetim_izi',
          ],
          tx: { from: 1, to: 9, label: 'BEGIN … COMMIT' },
          side: 'right',
        },
      },
    ],
    edges: [
      { from: 'tool', to: 'warehouse', label: 'DELETE' },
      { from: 'tool', to: 'db', label: 'DELETE' },
    ],
    // In 9:16 the tool sits between the stores, so both edges run straight past the lists.
    portrait: [
      { x: 190, y: 720, scale: 0.4 },
      { x: 190, y: 420, scale: 0.4 },
      { x: 190, y: 1010, scale: 0.4 },
    ],
  }
}
