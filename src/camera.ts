import { activeLink, type Code } from './code.ts'
import { heldTime, sortMarks, type Mark } from './marks.ts'

// Per-scene camera direction (S26). The camera is a zoom about a point in the diagram's own
// 1600 x 900 (or 900 x 1600) space, a pure function of the events and the time, so the preview,
// the thumbnails and the export show the same frame.
export type Rect = { x: number; y: number; w: number; h: number }
// The diagram point at the centre of the viewport, and the zoom. Rest: the viewport centre, 1.
export type View = { x: number; y: number; z: number }
// A shot starts at t and frames one node, or the whole diagram when node is null.
export type Shot = { t: number; node: string | null; zoom: number }

export const zoomLimits = { min: 1, max: 2.5, normal: 1.6 }
// Follow mode zooms in a little less than a hand-placed shot.
export const followZoom = 1.45
export const moveTime = 0.9
const world = (vertical: boolean) => (vertical ? { w: 900, h: 1600 } : { w: 1600, h: 900 })
// stage: where the moving diagram may show, below the title (the whole box in code scenes).
// viewport: where the subject has to stay, clear of the title and the captions.
export type Room = { stage: Rect; viewport: Rect }
export function cameraRoom(vertical: boolean, boxed = false, titleBottom = vertical ? 210 : 112): Room {
  const v = world(vertical)
  if (boxed)
    return { stage: { x: 0, y: 0, ...v }, viewport: { x: 20, y: 20, w: v.w - 40, h: v.h - 40 } }
  const top = Math.max(vertical ? 180 : 112, titleBottom)
  const bottom = vertical ? 1250 : 728
  return {
    stage: { x: 0, y: top, w: v.w, h: v.h - top },
    viewport: {
      x: vertical ? 24 : 32,
      y: top + 16,
      w: v.w - (vertical ? 48 : 64),
      h: bottom - top - 16,
    },
  }
}
export const restView = (vp: Rect): View => ({ x: vp.x + vp.w / 2, y: vp.y + vp.h / 2, z: 1 })
export const isRest = (v: View, vp: Rect) => {
  const r = restView(vp)
  return Math.abs(v.z - 1) < 1e-4 && Math.abs(v.x - r.x) < 0.05 && Math.abs(v.y - r.y) < 0.05
}

// Diagram point → screen point under a view.
export function project(p: [number, number], v: View, vp: Rect): [number, number] {
  const r = restView(vp)
  return [r.x + v.z * (p[0] - v.x), r.y + v.z * (p[1] - v.y)]
}

// The shots of a scene, in time order. Hand-placed camera events always count. With follow on,
// focus events and code-line links move the camera too; an explicit camera event in the same
// moment wins.
export function cameraShots(
  marks: Mark[] | undefined,
  nodeIds: string[],
  opts: { follow?: boolean; code?: Code | null } = {},
): Shot[] {
  const out: (Shot & { rank: number })[] = []
  const known = new Set(nodeIds)
  for (const m of sortMarks(marks ?? [])) {
    if (m.type === 'camera')
      out.push({
        t: m.t,
        node: m.node && known.has(m.node) ? m.node : null,
        zoom: clampZoom(m.zoom ?? zoomLimits.normal),
        rank: 2,
      })
    else if (opts.follow && m.type === 'focus')
      out.push({
        t: m.t,
        node: m.node && known.has(m.node) ? m.node : null,
        zoom: followZoom,
        rank: 1,
      })
  }
  if (opts.follow && opts.code?.links.length) {
    // Every moment a linked line becomes current, the camera frames its node.
    const times = [...new Set(opts.code.links.map((l) => l.t))].sort((a, b) => a - b)
    for (const t of times) {
      const link = activeLink(opts.code, t)
      const node = link && nodeIds[link.node]
      if (node) out.push({ t: link.t, node, zoom: followZoom, rank: 1 })
    }
  }
  out.sort((a, b) => a.t - b.t || a.rank - b.rank)
  const shots: Shot[] = []
  for (const s of out) {
    const last = shots.at(-1)
    const shot = { t: s.t, node: s.node, zoom: s.zoom }
    if (last && Math.abs(last.t - s.t) < 1e-6) shots[shots.length - 1] = shot
    else shots.push(shot)
  }
  return shots
}
export const clampZoom = (z: number) =>
  Math.max(zoomLimits.min, Math.min(zoomLimits.max, Number.isFinite(z) ? z : zoomLimits.normal))

// The view that frames a subject: as close as asked, but the subject keeps a margin inside the
// viewport and the view never shows past the edge of the stage.
export function frameView(target: Rect | null, zoom: number, room: Room): View {
  const vp = room.viewport,
    s = room.stage
  const r = restView(vp)
  if (!target) return r
  const margin = 0.86
  let z = Math.max(1, Math.min(clampZoom(zoom), (vp.w * margin) / target.w, (vp.h * margin) / target.h))
  for (; ; z = Math.max(1, z - 0.05)) {
    if (z === 1) return r
    // Centre the subject, then slide back so nothing outside the stage comes into view.
    const x = clampIn(target.x + target.w / 2, s.x + (r.x - s.x) / z, s.x + s.w - (s.x + s.w - r.x) / z)
    const y = clampIn(target.y + target.h / 2, s.y + (r.y - s.y) / z, s.y + s.h - (s.y + s.h - r.y) / z)
    const v = { x, y, z }
    if (inside(target, v, vp)) return v
  }
}
const clampIn = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export function inside(target: Rect, v: View, vp: Rect, slack = 0.5) {
  const [x0, y0] = project([target.x, target.y], v, vp)
  const [x1, y1] = project([target.x + target.w, target.y + target.h], v, vp)
  return (
    x0 >= vp.x - slack && y0 >= vp.y - slack && x1 <= vp.x + vp.w + slack && y1 <= vp.y + vp.h + slack
  )
}

const smooth = (u: number) => {
  const v = Math.max(0, Math.min(1, u))
  return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2
}
// Zoom is blended in log space, so a move in and a move out feel equally fast. The view stays
// put while a hold freezes the scene. A cut jumps straight to each shot.
export function viewAt(
  shots: Shot[],
  marks: Mark[] | undefined,
  time: number,
  viewOf: (s: Shot) => View,
  rest: View,
  cut = false,
): View {
  const now = heldTime(marks ?? [], time) ?? time
  let from = rest
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i]
    if (s.t > now) break
    const next = shots[i + 1]
    const to = viewOf(s)
    // Where this move stands at the next shot's start, or now.
    const end = next && next.t <= now ? next.t : now
    const u = cut ? 1 : smooth((end - s.t) / moveTime)
    from = blend(from, to, u)
  }
  return from
}
function blend(a: View, b: View, u: number): View {
  if (u >= 1) return b
  if (u <= 0) return a
  const z = Math.exp(Math.log(a.z) + (Math.log(b.z) - Math.log(a.z)) * u)
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z }
}
