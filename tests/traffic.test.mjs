import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  trafficEvents,
  trafficState,
  trafficLabel,
  trafficTone,
  strideFor,
  peak,
  drawCap,
  linger,
} from '../src/traffic.ts'
import { diagramError, limits } from '../src/diagram.ts'
import { diagramState, backoffMarks } from '../src/marks.ts'

const flow = (extra = {}) => ({
  route: ['a', 'b', 'c'],
  count: 1000,
  start: 0,
  spread: 2,
  hop: 0.5,
  ...extra,
})
const states = (flows, t, stride = 1) =>
  trafficState(
    trafficEvents(flows),
    flows.reduce((n, f) => n + f.count, 0),
    t,
    stride,
  )

test('events are deterministic: same definition, same state at the same time', () => {
  const f = [flow({ fail: { at: 'c', share: 0.3 }, retry: { after: 1, jitter: 1, max: 3 } })]
  assert.deepEqual(trafficEvents(f), trafficEvents(f))
  for (const t of [0.3, 1.7, 4.2, 9]) assert.deepEqual(states(f, t), states(f, t))
})

test('every request finishes once its time has passed', () => {
  const f = [flow()]
  const end = states(f, 2 + 2 * 0.5 + linger + 0.01)
  assert.equal(end.done, 1000)
  assert.equal(end.flying + end.waiting + end.lost, 0)
  assert.equal(trafficTone(end), 'ok')
  assert.equal(trafficTone(states(f, 0.5)), 'busy')
  const start = states(f, 0)
  assert.equal(start.done, 0)
})

test('packets move along the route at a constant speed per edge', () => {
  const [seg] = trafficEvents([{ ...flow(), count: 1, spread: 0 }])
  assert.deepEqual([seg.t0, seg.t1, seg.hops], [0, 1, 2])
  const p = (t) => trafficState([seg], 1, t).packets[0]
  assert.deepEqual([p(0.25).edge, p(0.25).u], [0, 0.5])
  assert.deepEqual([p(0.75).edge, p(0.75).u], [1, 0.5])
  assert.equal(p(1.1).phase, 'ok')
  assert.equal(trafficState([seg], 1, 1 + linger + 0.01).packets.length, 0)
})

test('failures without retries are lost; with retries most succeed later', () => {
  const lost = states([flow({ fail: { at: 'b', share: 0.3 } })], 20)
  assert.equal(lost.done + lost.lost, 1000)
  assert.ok(lost.lost > 240 && lost.lost < 360, String(lost.lost))
  assert.equal(trafficTone(lost), 'fail')
  const retried = [flow({ fail: { at: 'b', share: 0.3 }, retry: { after: 1, jitter: 0, max: 3 } })]
  const later = states(retried, 60)
  // 0.3^4 of the requests still fail after three retries.
  assert.ok(later.lost < 25, String(later.lost))
  assert.equal(later.done + later.lost, 1000)
  assert.ok(states(retried, 2.6).waiting > 0)
  assert.match(trafficLabel(states(retried, 2.6)), /tekrar bekliyor/)
})

test('a failed request stops at the failing node', () => {
  const segs = trafficEvents([{ ...flow(), count: 200, fail: { at: 'b', share: 1 } }])
  assert.ok(segs.every((s) => s.hops === 1 && !s.ok))
})

test('jitter spreads retries: the busiest moment is lower than without jitter', () => {
  const herd = (jitter) =>
    peak(
      trafficEvents([
        flow({ spread: 0, fail: { at: 'c', share: 0.5 }, retry: { after: 1, jitter, max: 2 } }),
      ]).filter((s) => s.attempt > 0),
    )
  // Each retry stays visible for its travel time, so jitter shorter than that cannot help.
  assert.equal(herd(1), herd(0))
  assert.ok(herd(3) < herd(0) * 0.6, herd(3) + ' / ' + herd(0))
  assert.ok(herd(6) < herd(0) / 3, herd(6) + ' / ' + herd(0))
})

test('1000 simultaneous requests are drawn sampled, and the sampling is stable', () => {
  const f = [flow({ spread: 0 })]
  const segs = trafficEvents(f)
  const stride = strideFor(segs)
  assert.equal(peak(segs), 1000)
  assert.equal(stride, Math.ceil(1000 / drawCap))
  const st = trafficState(segs, 1000, 0.4, stride)
  assert.ok(st.packets.length <= drawCap)
  // Counts stay exact even though fewer packets are drawn.
  assert.equal(st.flying, 1000)
  assert.equal(strideFor(trafficEvents([flow({ count: 100 })])), 1)
})

test('traffic must follow existing edges and stay within limits', () => {
  const d = (traffic) => ({
    v: 1,
    nodes: ['a', 'b', 'c'].map((id, i) => ({
      id,
      item: 'rack',
      hue: 'purple',
      x: 300 + i * 500,
      y: 450,
      scale: 0.8,
      label: id,
    })),
    edges: [
      { from: 'a', to: 'b' },
      { from: 'c', to: 'b' },
    ],
    traffic,
  })
  assert.equal(diagramError(d([flow()])), '')
  assert.match(diagramError(d([flow({ route: ['a', 'c'] })])), /bağlantısı olmayan/)
  assert.match(diagramError(d([flow({ route: ['a', 'x'] })])), /olmayan düğüm/)
  assert.match(diagramError(d([flow({ fail: { at: 'a', share: 0.1 } })])), /hata noktası/)
  assert.notEqual(diagramError(d([flow({ count: limits.packets + 1 })])), '')
  const heavy = flow({ count: 5000, retry: { after: 1, jitter: 0, max: 2 } })
  assert.match(diagramError(d([heavy])), /deneme üretebilir/)
})

test('narrator marks still drive the diagram state', () => {
  assert.match(diagramState(backoffMarks(), 7.5).label, /4\. deneme/)
})
