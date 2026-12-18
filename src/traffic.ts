// Many requests as events. Each attempt of each request is one segment with a start and an
// end time; the picture at any moment is a pure function of the segments and the time.
import type { Flow } from './diagram.ts'

// A deterministic number in [0, 1) from integers: same definition, same frames.
export function unit(...input: number[]) {
  let h = 2166136261
  for (const v of input) {
    h = Math.imul(h ^ (v + 0x9e3779b9), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
  }
  return (h >>> 0) / 4294967296
}

export type Segment = {
  flow: number
  packet: number
  attempt: number
  t0: number
  t1: number
  // Edges travelled in this attempt, and edges in the whole route.
  hops: number
  edges: number
  ok: boolean
  // Start of the next attempt after a failure, if there is one.
  retryAt?: number
}
// Seconds a finished or failed request stays visible at the node where it ended.
export const linger = 0.4

// Retries wait `after` seconds, doubling after each failure, plus up to `jitter` random seconds.
export function trafficEvents(flows: Flow[]): Segment[] {
  const out: Segment[] = []
  flows.forEach((f, fi) => {
    const edges = f.route.length - 1
    const failAt = f.fail ? f.route.indexOf(f.fail.at) : -1
    const tries = 1 + (f.retry?.max ?? 0)
    for (let k = 0; k < f.count; k++) {
      let t = f.start + f.spread * unit(fi, k, 0)
      for (let a = 0; a < tries; a++) {
        const failed = failAt > 0 && unit(fi, k, a + 1) < f.fail!.share
        const hops = failed ? failAt : edges
        const seg: Segment = {
          flow: fi,
          packet: k,
          attempt: a,
          t0: t,
          t1: t + hops * f.hop,
          hops,
          edges,
          ok: !failed,
        }
        out.push(seg)
        if (!failed || !f.retry || a === tries - 1) break
        t = seg.t1 + f.retry.after * 2 ** a + f.retry.jitter * unit(fi, k, a + 101)
        seg.retryAt = t
      }
    }
  })
  return out.sort((x, y) => x.t0 - y.t0 || x.flow - y.flow || x.packet - y.packet)
}

export type Packet = {
  flow: number
  // Edge index along the route and the position on that edge, 0..1.
  edge: number
  u: number
  phase: 'go' | 'ok' | 'fail'
  // 1 while moving, then fades to 0 during `linger`.
  alpha: number
}
export type TrafficState = {
  packets: Packet[]
  requests: number
  done: number
  waiting: number
  // Attempts that failed and will not be retried.
  lost: number
  flying: number
}

// Requests visible together at the busiest moment. Drawing more than `cap` would only
// cost time, so the renderer draws every n-th request and says so on screen.
export function peak(segs: Segment[]) {
  const marks: [number, number][] = []
  for (const s of segs) marks.push([s.t0, 1], [s.t1 + linger, -1])
  marks.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let now = 0,
    most = 0
  for (const [, d] of marks) most = Math.max(most, (now += d))
  return most
}
export const drawCap = 300
export const strideFor = (segs: Segment[]) => Math.max(1, Math.ceil(peak(segs) / drawCap))

export function trafficState(
  segs: Segment[],
  requests: number,
  time: number,
  stride = 1,
): TrafficState {
  const state: TrafficState = { packets: [], requests, done: 0, waiting: 0, lost: 0, flying: 0 }
  for (const s of segs) {
    if (s.t0 > time) break
    const drawn = s.packet % stride === 0
    if (time < s.t1) {
      state.flying++
      if (!drawn) continue
      const p = ((time - s.t0) / (s.t1 - s.t0)) * s.hops
      const edge = Math.min(s.hops - 1, Math.floor(p))
      state.packets.push({ flow: s.flow, edge, u: p - edge, phase: 'go', alpha: 1 })
      continue
    }
    if (s.ok) state.done++
    else if (s.retryAt !== undefined && s.retryAt > time) state.waiting++
    else if (s.retryAt === undefined) state.lost++
    if (drawn && time < s.t1 + linger)
      state.packets.push({
        flow: s.flow,
        edge: s.hops - 1,
        u: 1,
        phase: s.ok ? 'ok' : 'fail',
        alpha: 1 - (time - s.t1) / linger,
      })
  }
  return state
}

export function trafficLabel(st: TrafficState) {
  const parts = [st.done + '/' + st.requests + ' başarılı']
  if (st.flying) parts.push(st.flying + ' yolda')
  if (st.waiting) parts.push(st.waiting + ' tekrar bekliyor')
  if (st.lost) parts.push(st.lost + ' başarısız')
  return parts.join('   ·   ')
}
export const trafficTone = (st: TrafficState) =>
  st.lost ? 'fail' : st.done === st.requests ? 'ok' : st.flying || st.waiting ? 'busy' : 'idle'
