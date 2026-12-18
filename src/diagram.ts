// A scene diagram as data: nodes, edges and an optional portrait layout. The 17 scene
// kinds are presets of this schema, so a new topic needs a definition, not renderer code.
// Events over time are the narrator marks (marks.ts); the camera is described here.
import { z } from 'zod'
import type { Kind } from './model.ts'

export const items = ['laptop', 'rack', 'data', 'redis', 'queue', 'load'] as const
export type Item = (typeof items)[number]
export const itemNames: Record<Item, string> = {
  laptop: 'İstemci',
  rack: 'Sunucu',
  data: 'Veritabanı',
  redis: 'Önbellek',
  queue: 'Kuyruk',
  load: 'Ara katman',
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

export const limits = { nodes: 40, edges: 80, label: 32 }
const id = z.string().regex(/^[a-z0-9_-]{1,24}$/)
const placed = { x: z.number().min(0).max(1600), y: z.number().min(0).max(900) }
export const nodeSchema = z.object({
  id,
  item: z.enum(items),
  hue: z.enum(hues),
  ...placed,
  scale: z.number().min(0.3).max(2),
  label: z.string().trim().min(1).max(limits.label),
  faded: z.boolean().optional(),
})
export const edgeSchema = z.object({ from: id, to: id, blocked: z.boolean().optional() })
const portraitSchema = z.object({
  x: z.number().min(0).max(900),
  y: z.number().min(0).max(1600),
  scale: z.number().min(0.3).max(2),
})
export const diagramSchema = z
  .object({
    v: z.literal(1),
    nodes: z.array(nodeSchema).max(limits.nodes),
    edges: z.array(edgeSchema).max(limits.edges),
    // Optional hand-placed 9:16 positions, one per node. Without it the layout is derived.
    portrait: z.array(portraitSchema).max(limits.nodes).optional(),
    // A slow zoom in and out over the scene. Off for still diagrams.
    camera: z.object({ breathe: z.boolean() }).optional(),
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
export const tunedPortrait = (d: Diagram) => !d.portrait && !!tuned[d.nodes.length]
export function portraitLayout(d: Diagram): { x: number; y: number; scale: number }[] {
  if (d.portrait) return d.portrait
  const n = d.nodes.length
  if (!n) return []
  if (tuned[n]) return tuned[n].map(([x, y, scale]) => ({ x, y, scale }))
  // Turn the landscape flow by a quarter: left to right becomes top to bottom.
  const xs = d.nodes.map((v) => v.x),
    ys = d.nodes.map((v) => v.y)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const a = portraitArea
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
