import { cameraFrame, demoTime, type DemoFrame } from './demo.ts'
// Orthographic Three.js scene graph projected into Canvas2D. The same deterministic
// renderer drives thumbnails, scrubbing and offline WebCodecs frames, even without WebGL.
import { OrthographicCamera, Vector3, Object3D, CatmullRomCurve3, Vector2, Color } from 'three'
import { pad, type Scene, type Kind } from './model.ts'
import {
  cameraRoom,
  cameraShots,
  frameView,
  isRest,
  project,
  restView,
  viewAt,
  type View,
} from './camera.ts'
import {
  diagramFor,
  palette,
  positions,
  tunedPortrait,
  stateNames,
  type DiagramNode,
  type Diagram,
  type Item,
  edgeMid,
  edgeFont,
  groupBoxes,
  groupFont,
  labelBoxes,
  nodeLabelBoxes,
  edgeLabelBoxes,
  listBoxes,
  listState,
  rowIcons,
  subjectBox,
  type ListBox,
  type RowState,
} from './diagram.ts'
import {
  backoffMarks,
  diagramState,
  eventState,
  hasEvents,
  hasLegacy,
  type DiagramState,
  type EventState,
  type Mark,
} from './marks.ts'
import { type Theme, theme } from './theme.ts'
import { isoDevice, board, ground, dot, calmHue, darkGround, lightGround, type Ground } from './iso.ts'
import { hookLine, hookFade } from './hook.ts'
import { termBox, termRows, typingNow, type Tone as TermTone } from './terminal.ts'
import {
  trafficEvents,
  trafficState,
  trafficLabel,
  trafficTone,
  strideFor,
  type Segment,
  type TrafficState,
} from './traffic.ts'
import { type Code, type Token, activeLink, codeLines, tokenize, windowFor, limits } from './code.ts'
type C = CanvasRenderingContext2D
type P = [number, number]
type Node = [Item, string, number, number, number, string]
const blue = '#439cff',
  purple = '#a382ff',
  green = '#38e7b5',
  red = '#ff605e',
  amber = '#ffba50'
function mix(hex: string, f: number) {
  const col = new Color(hex).lerp(
    new Color(f > 0 ? 0xffffff : 0x020416),
    f > 0 ? f : 1 - (1 + f) ** 2.5,
  )
  return '#' + col.getHexString()
}
function gradient(c: C, x: number, y: number, u: number, v: number, ...colors: string[]) {
  const g = c.createLinearGradient(x, y, u, v)
  colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s))
  return g
}
function glow(c: C, x: number, y: number, r: number, color: string, opacity = 1) {
  c.save()
  c.globalAlpha *= opacity
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.restore()
}
function poly(c: C, p: P[], fill: string | CanvasGradient, stroke?: string, width = 1.5, round = 0) {
  c.beginPath()
  if (round) {
    const [x, y] = p[0],
      last = p.at(-1)!
    c.moveTo((x + last[0]) / 2, (y + last[1]) / 2)
    p.forEach(([a, b], i) => {
      const [u, v] = p[(i + 1) % p.length]
      c.arcTo(a, b, u, v, round)
    })
  } else p.forEach(([x, y]) => c.lineTo(x, y))
  c.closePath()
  c.fillStyle = fill
  c.fill()
  if (stroke) {
    c.lineWidth = width
    c.strokeStyle = stroke
    c.stroke()
  }
}
function line(c: C, p: P[], col: string | CanvasGradient, width = 2) {
  c.beginPath()
  p.forEach(([x, y]) => c.lineTo(x, y))
  c.strokeStyle = col
  c.lineWidth = width
  c.stroke()
}
function circle(c: C, x: number, y: number, r: number, color: string) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
}
const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 5000)
camera.position.set(0, 510, 1000)
camera.lookAt(0, 0, 0)
camera.updateMatrixWorld()
function device(
  c: C,
  [type, col, cx, cy, scale, label]: Node,
  thumb: boolean,
  ink = '#edf3ff',
  halo = '#080d1a',
  flat: Ground | null = null,
) {
  if (flat) {
    c.save()
    c.translate(cx, cy)
    c.scale(scale, scale)
    isoDevice(c, type, col, ink, flat)
    c.restore()
    if (thumb) return
    c.font = '600 33px Inter'
    c.textAlign = 'center'
    haloText(c, label, cx, cy + 134 * scale + 34, ink, halo)
    return
  }
  c.save()
  c.translate(cx, cy)
  c.scale(scale, scale)
  const obj = new Object3D()
  obj.rotation.y = type === 'laptop' ? 0.59 : -0.65
  obj.updateMatrixWorld()
  const v3 = new Vector3()
  const pt = (x: number, z: number, y: number): P => {
    const v = v3.set(x, y, z).applyMatrix4(obj.matrixWorld).project(camera)
    return [v.x, -v.y]
  }
  const tint = (f: number) => mix(col, f)
  const corners = (w: number, d: number, y: number, x = 0, z = 0): P[] => [
    pt(x - w / 2, z - d / 2, y),
    pt(x + w / 2, z - d / 2, y),
    pt(x + w / 2, z + d / 2, y),
    pt(x - w / 2, z + d / 2, y),
  ]
  const slab = (
    w: number,
    d: number,
    y: number,
    h: number,
    top: string | CanvasGradient,
    side: string | CanvasGradient,
    edge: string,
    r = 8,
    x = 0,
    z = 0,
  ) => {
    const a = corners(w, d, y, x, z),
      b = corners(w, d, y - h, x, z)
    const [l, f, rt] = type === 'laptop' ? [0, 3, 2] : [3, 2, 1]
    poly(c, [a[l], a[f], a[rt], b[rt], b[f], b[l]], side, edge, 1.5, Math.min(r, h * 0.22))
    line(c, [a[f], b[f]], edge, 1.5)
    poly(c, a, top, edge, 2, r)
  }
  const shade = (n: number) =>
    gradient(c, -n, 0, n, 0, tint(-0.78), tint(-0.58), tint(-0.43), tint(-0.85), tint(-0.69))
  c.save()
  c.scale(1, 0.54)
  glow(c, 0, 0, 330, col, 0.33)
  c.restore()
  slab(280, 280, -6, 16, '#0e1221', '#0a0c1a', tint(-0.45), 12)
  c.shadowColor = col
  c.shadowBlur = 15
  slab(279, 279, 1, 6, tint(-0.34), col, col, 12)
  c.shadowBlur = 0
  slab(
    284,
    284,
    22,
    22,
    gradient(c, -145, -55, 145, 35, tint(-0.47), tint(-0.85), tint(-0.55)),
    shade(204),
    tint(-0.12),
    12,
  )
  poly(c, corners(264, 264, 23), '#090f2277', col + '85', 1.4, 7)
  if (type === 'rack') {
    for (let i = 0; i < 3; i++) {
      const y = 95 + i * 81
      c.shadowBlur = 15
      c.shadowColor = col
      slab(190, 182, y - 61, 10, tint(-0.43), tint(-0.18), tint(-0.13), 6)
      c.shadowBlur = 0
      slab(
        216,
        202,
        y,
        65,
        gradient(c, -120, -240, 120, -174, tint(-0.03), tint(-0.38), tint(-0.55)),
        gradient(c, -142, 0, 144, 0, tint(-0.59), tint(-0.46), tint(-0.53), tint(-0.82), tint(-0.74)),
        tint(0.06),
        6,
      )
      poly(
        c,
        [pt(-95, 102, y - 10), pt(95, 102, y - 10), pt(95, 102, y - 55), pt(-95, 102, y - 55)],
        '#0e0c2e99',
        tint(-0.28),
        1,
        4,
      )
      for (let j = 0; j < 3; j++) {
        const [x, b] = pt(-72 + j * 21, 103, y - 31)
        glow(c, x, b, 15, col, 0.82)
        circle(c, x, b, 5, j === 0 ? '#b9fff4' : '#f1deff')
      }
      for (let j = 0; j < 7; j++)
        line(c, [pt(20 + j * 10, 103, y - 21), pt(20 + j * 10, 103, y - 43)], tint(-0.08), 3)
      for (let j = 0; j < 11; j++)
        line(c, [pt(109, -70 + j * 9, y - 20), pt(109, -70 + j * 9, y - 45)], tint(-0.51), 3)
    }
    poly(c, corners(194, 181, 258), 'transparent', '#ffffff38', 1.4, 4)
  } else if (type === 'data') {
    const disk = (
      y: number,
      h: number,
      r: number,
      side: string | CanvasGradient,
      top: string | CanvasGradient,
      edge: string,
    ) => {
      const ry = r * 0.452
      c.beginPath()
      c.ellipse(0, y + h, r, ry, 0, 0, Math.PI)
      c.lineTo(-r, y)
      c.ellipse(0, y, r, ry, 0, Math.PI, 2 * Math.PI)
      c.closePath()
      c.fillStyle = side
      c.fill()
      c.strokeStyle = edge
      c.lineWidth = 2
      c.stroke()
      c.beginPath()
      c.ellipse(0, y, r, ry, 0, 0, Math.PI * 2)
      c.fillStyle = top
      c.fill()
      c.stroke()
    }
    for (let i = 0; i < 3; i++) {
      const y = -94 - i * 70
      c.shadowBlur = 18
      c.shadowColor = col
      disk(y + 51, 17, 99, tint(0.26), col, col)
      c.shadowBlur = 0
      disk(
        y,
        59,
        114,
        gradient(c, -114, 0, 114, 0, tint(-0.45), tint(-0.09), tint(-0.34), tint(-0.64), tint(-0.44)),
        gradient(c, -90, y - 30, 55, y + 53, tint(0.32), col, tint(-0.28)),
        tint(0.25),
      )
      const x = 59
      glow(c, x, y + 72, 16, col, 0.8)
      circle(c, x, y + 72, 5, '#dcfff6')
    }
    c.beginPath()
    c.ellipse(0, -234, 101, 44, 0, 0, Math.PI * 2)
    c.strokeStyle = '#ffffff77'
    c.lineWidth = 1.8
    c.stroke()
  } else if (type === 'laptop') {
    slab(
      252,
      175,
      40,
      13,
      gradient(c, -70, 0, 70, 0, tint(-0.5), tint(-0.15), tint(-0.36)),
      shade(132),
      tint(0.25),
      5,
    )
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 13; j++)
        poly(c, corners(14, 12, 42, -101 + j * 17, -54 + i * 16), tint(-0.72), undefined, 1, 1)
    poly(c, corners(73, 39, 42, 0, 55), tint(-0.45), tint(0.15), 1, 2)
    const face = (x: number, y: number, z = 0) => pt(x, -79 - (y - 40) * 0.145 + z, y)
    const scr = (r: number, z: number) => [
      face(-127 + r, 42 + r, z),
      face(127 - r, 42 + r, z),
      face(127 - r, 216 - r, z),
      face(-127 + r, 216 - r, z),
    ]
    poly(
      c,
      [...scr(0, -10).slice(0, 4), face(-127, 216), face(-127, 42)],
      tint(-0.31),
      tint(0.22),
      2,
      3,
    )
    poly(c, scr(0, 0), tint(-0.64), tint(0.4), 3, 8)
    poly(
      c,
      scr(10, 1),
      gradient(c, -130, -128, 60, -160, tint(-0.24), tint(-0.76), tint(-0.45)),
      col,
      2,
      3,
    )
    c.shadowColor = col
    c.shadowBlur = 17
    for (const sign of [-1, 1])
      line(c, [face(sign * 38, 160), face(sign * 65, 130), face(sign * 38, 100)], '#cbfaff', 10)
    line(c, [face(-13, 89), face(13, 172)], '#ecffff', 10)
    c.shadowBlur = 0
  } else if (type === 'redis') {
    for (let i = 0; i < 3; i++) {
      const y = 89 + i * 60
      slab(
        216,
        216,
        y,
        43,
        gradient(c, -130, -250, 130, -130, tint(0.12), tint(-0.1)),
        gradient(c, -135, 0, 135, 0, tint(-0.32), tint(-0.51), tint(-0.68)),
        tint(0.1),
        11,
      )
    }
    const h = 211
    poly(c, corners(70, 62, h, 39, -40), '#fff9f5')
    const diamond = Array.from({ length: 24 }, (_, i) =>
      pt(-42 + Math.cos((i * Math.PI) / 12) * 30, 39 + Math.sin((i * Math.PI) / 12) * 30, h),
    )
    poly(c, diamond, '#fff9f5')
    poly(c, [pt(0, 63, h), pt(60, 4, h), pt(67, 66, h)], tint(-0.62))
    poly(
      c,
      Array.from({ length: 10 }, (_, i) =>
        pt(
          -43 + Math.cos((i * Math.PI) / 5) * (i % 2 ? 17 : 40),
          -40 + Math.sin((i * Math.PI) / 5) * (i % 2 ? 17 : 40),
          h,
        ),
      ),
      'white',
    )
  } else if (type === 'worker') {
    // Two stacked boxes with a gear on top: a process that does background work.
    for (let i = 0; i < 2; i++)
      slab(
        196,
        196,
        104 + i * 78,
        64,
        gradient(c, -120, -220, 120, -120, tint(0.05), tint(-0.32)),
        shade(140),
        tint(0.12),
        9,
      )
    const h = 183
    const teeth = Array.from({ length: 24 }, (_, i) => {
      const r = i % 2 ? 50 : 66,
        a = (i * Math.PI) / 12
      return pt(Math.cos(a) * r, Math.sin(a) * r, h)
    })
    c.shadowColor = col
    c.shadowBlur = 14
    poly(c, teeth, '#f4fff9', undefined, 1, 2)
    c.shadowBlur = 0
    poly(
      c,
      Array.from({ length: 16 }, (_, i) =>
        pt(Math.cos((i * Math.PI) / 8) * 22, Math.sin((i * Math.PI) / 8) * 22, h),
      ),
      tint(-0.6),
    )
  } else if (type === 'user') {
    // A person facing the viewer: shoulders and a head above the plinth.
    const top = pt(0, 0, 24)[1]
    c.shadowColor = col
    c.shadowBlur = 18
    c.beginPath()
    c.ellipse(0, top - 22, 96, 92, 0, Math.PI, 2 * Math.PI)
    c.closePath()
    c.fillStyle = gradient(c, -96, top - 110, 96, top, tint(0.18), col, tint(-0.45))
    c.fill()
    c.shadowBlur = 0
    c.strokeStyle = tint(0.3)
    c.lineWidth = 2
    c.stroke()
    c.beginPath()
    c.arc(0, top - 172, 54, 0, Math.PI * 2)
    c.fillStyle = gradient(c, -40, top - 226, 40, top - 118, tint(0.4), tint(-0.2))
    c.fill()
    c.stroke()
  } else if (type === 'lock') {
    // A padlock: shackle above a solid body with a keyhole.
    const top = pt(0, 0, 150)[1]
    c.strokeStyle = tint(0.25)
    c.lineWidth = 24
    c.beginPath()
    c.moveTo(-58, top + 20)
    c.lineTo(-58, top - 46)
    c.arc(0, top - 46, 58, Math.PI, 2 * Math.PI)
    c.lineTo(58, top + 20)
    c.stroke()
    c.shadowColor = col
    c.shadowBlur = 16
    slab(
      188,
      150,
      150,
      122,
      gradient(c, -120, -200, 120, -120, tint(0.15), tint(-0.2)),
      shade(130),
      tint(0.25),
      14,
    )
    c.shadowBlur = 0
    const [kx, ky] = pt(0, 76, 92)
    circle(c, kx, ky - 10, 15, tint(-0.75))
    poly(
      c,
      [
        [kx - 8, ky - 6],
        [kx + 8, ky - 6],
        [kx + 12, ky + 26],
        [kx - 12, ky + 26],
      ],
      tint(-0.75),
    )
  } else if (type === 'clock') {
    // A clock face on a short stand. The hands are fixed so frames stay deterministic.
    slab(120, 120, 60, 36, tint(-0.2), shade(80), col, 8)
    const [, sy] = pt(0, 0, 60)
    const cy = sy - 128,
      r = 104
    c.shadowColor = col
    c.shadowBlur = 20
    c.beginPath()
    c.arc(0, cy, r, 0, Math.PI * 2)
    c.fillStyle = gradient(c, -r, cy - r, r, cy + r, tint(-0.55), tint(-0.85))
    c.fill()
    c.shadowBlur = 0
    c.lineWidth = 9
    c.strokeStyle = col
    c.stroke()
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      line(
        c,
        [
          [Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14)],
          [Math.cos(a) * (r - (i % 3 ? 24 : 34)), cy + Math.sin(a) * (r - (i % 3 ? 24 : 34))],
        ],
        tint(0.35),
        i % 3 ? 3 : 6,
      )
    }
    line(
      c,
      [
        [0, cy],
        [0, cy - 70],
      ],
      '#ffffff',
      8,
    )
    line(
      c,
      [
        [0, cy],
        [-42, cy - 24],
      ],
      '#ffffff',
      10,
    )
    circle(c, 0, cy, 9, col)
  } else if (type === 'terminal') {
    // A standing screen with a prompt.
    slab(
      232,
      150,
      186,
      158,
      gradient(c, -120, -260, 120, -200, tint(0.05), tint(-0.35)),
      shade(150),
      tint(0.2),
      10,
    )
    const f = (x: number, y: number) => pt(x, 76, y)
    poly(c, [f(-96, 172), f(96, 172), f(96, 44), f(-96, 44)], '#060a14', col, 2, 6)
    c.shadowColor = col
    c.shadowBlur = 12
    line(c, [f(-74, 140), f(-44, 112), f(-74, 84)], '#d9fbff', 8)
    line(c, [f(-26, 76), f(30, 76)], '#d9fbff', 8)
    c.shadowBlur = 0
  } else if (type === 'file') {
    // A page with a folded corner and a few lines of text, facing the viewer.
    const top = pt(0, 0, 24)[1]
    const [w, h, fold] = [150, 196, 44]
    const x0 = -w / 2,
      y0 = top - 16 - h
    c.shadowColor = col
    c.shadowBlur = 16
    poly(
      c,
      [
        [x0, y0],
        [x0 + w - fold, y0],
        [x0 + w, y0 + fold],
        [x0 + w, y0 + h],
        [x0, y0 + h],
      ],
      gradient(c, x0, y0, x0 + w, y0 + h, '#fbfdff', tint(0.55)),
      tint(0.1),
      2,
      4,
    )
    c.shadowBlur = 0
    poly(
      c,
      [
        [x0 + w - fold, y0],
        [x0 + w - fold, y0 + fold],
        [x0 + w, y0 + fold],
      ],
      tint(0.2),
    )
    for (let i = 0; i < 5; i++)
      line(
        c,
        [
          [x0 + 22, y0 + 74 + i * 24],
          [x0 + w - (i % 2 ? 46 : 24), y0 + 74 + i * 24],
        ],
        tint(-0.35),
        7,
      )
  } else if (type === 'cloud') {
    // A cloud outline above the plinth.
    const top = pt(0, 0, 24)[1] - 120
    c.shadowColor = col
    c.shadowBlur = 20
    c.beginPath()
    c.moveTo(-118, top + 52)
    c.arc(-70, top + 4, 52, Math.PI * 0.62, Math.PI * 1.55)
    c.arc(4, top - 30, 74, Math.PI * 1.12, Math.PI * 1.92)
    c.arc(80, top + 14, 50, Math.PI * 1.45, Math.PI * 0.4)
    c.closePath()
    c.fillStyle = gradient(c, -120, top - 100, 120, top + 60, tint(0.45), col, tint(-0.35))
    c.fill()
    c.shadowBlur = 0
    c.strokeStyle = tint(0.5)
    c.lineWidth = 2.5
    c.stroke()
  } else {
    for (let i = 0; i < 3; i++) slab(138, 138, 84 + i * 63, 48, tint(-0.2), shade(86), col)
    if (type === 'load') {
      line(
        c,
        [
          [0, -139],
          [0, -174],
          [-31, -196],
        ],
        'white',
        7,
      )
      line(
        c,
        [
          [0, -174],
          [31, -196],
        ],
        'white',
        7,
      )
    }
  }
  c.restore()
  if (thumb) return
  c.font = '600 33px Inter'
  c.textAlign = 'center'
  haloText(c, label, cx, cy + 134 * scale + 34, ink, halo)
}
function path(a: Node, b: Node) {
  const dx = b[2] - a[2],
    dy = b[3] - a[3]
  if (b[2] - a[2] > 920)
    return new CatmullRomCurve3([
      new Vector3(a[2], a[3], 0),
      new Vector3(800, 701, 0),
      new Vector3(b[2], b[3], 0),
    ])
  const points = [
    new Vector3(a[2], a[3], 0),
    new Vector3(a[2] + dx * 0.3, a[3] + dy * 0.3, 0),
    new Vector3(b[2] - dx * 0.3, b[3] - dy * 0.3, 0),
    new Vector3(b[2], b[3], 0),
  ]
  return new CatmullRomCurve3(points)
}
const aDistance = (a: Node, b: Node) => Math.hypot(a[2] - b[2], a[3] - b[3])
function link(c: C, a: Node, b: Node, t: number, still = false, ink = '', soft = false) {
  const curve = path(a, b)
  const points = curve.getPoints(32).map((v) => [v.x, v.y] as P)
  // The light look (S55): a dashed ink route, and a solid dot travelling it.
  if (ink && still) {
    c.save()
    c.setLineDash([11, 9])
    line(c, points, ink + 'a6', 3.5)
    c.restore()
    return
  }
  if (ink) {
    const cycle = (t + 1.1) % 4.4
    const returning = cycle >= 2.2
    const span = 0.5 - ((a[4] + b[4]) * 65) / aDistance(a, b)
    const u = 0.5 + Math.max(0.15, span) * Math.sin(Math.PI * (cycle / 2.2 - 0.5))
    const v = curve.getPointAt(u)
    const col = returning ? b[1] : a[1]
    c.drawImage(dot(soft ? calmHue(col) : col, ink), v.x - 16, v.y - 16, 32, 32)
    return
  }
  if (still) {
    const g = gradient(c, a[2], a[3], b[2], b[3], a[1], b[1])
    c.save()
    c.globalAlpha = 0.16
    line(c, points, g, 16)
    c.globalAlpha = 0.35
    line(c, points, g, 5)
    c.globalAlpha = 1
    c.setLineDash([12, 13])
    line(c, points, g, 4)
    c.restore()
  } else {
    const cycle = (t + 1.1) % 4.4
    const returning = cycle >= 2.2
    const span = 0.5 - ((a[4] + b[4]) * 65) / aDistance(a, b)
    const u = 0.5 + Math.max(0.15, span) * Math.sin(Math.PI * (cycle / 2.2 - 0.5))
    const tail = (returning ? 1 : -1) * 0.075 * Math.cos(Math.PI * (cycle / 2.2 - 0.5))
    const v = curve.getPointAt(u),
      p = curve.getPointAt(Math.max(0, Math.min(1, u - Math.abs(tail) * (returning ? -1 : 1))))
    const color = mix(returning ? b[1] : a[1], 0.32)
    line(
      c,
      [
        [p.x, p.y],
        [v.x, v.y],
      ],
      gradient(c, p.x, p.y, v.x, v.y, color + '00', color),
      6,
    )
    glow(c, v.x, v.y, 34, returning ? b[1] : a[1])
    glow(c, v.x, v.y, 16, color)
    circle(c, v.x, v.y, 6, '#ffffff')
  }
}
// The flat looks (S55): which surfaces they stand on, and whether neon hues are calmed.
const groundOf = (t: Theme): Ground | null =>
  t.flat === 'dark' ? darkGround : t.flat ? lightGround : null
const paint = (t: Theme, col: string) => (t.flat === 'light' ? calmHue(col) : col)
function background(c: C, t: Theme) {
  if (t.flat) return ground(c, t.bg, t.dots, 1600, 900)
  c.fillStyle = t.bg
  c.fillRect(0, 0, 1600, 900)
  glow(c, 800, 395, 870, t.glowA, 0.45)
  glow(c, 360, 560, 550, t.glowB, 0.23)
  const center = new Vector2(800, 490)
  for (let i = -26; i <= 26; i++)
    for (const d of [-1, 1]) {
      const y = center.y + i * 57
      line(
        c,
        [
          [0, y - d * 390],
          [1600, y + d * 390],
        ],
        t.grid,
        1.3,
      )
      for (let j = -7; j <= 7; j++) {
        const x = center.x + j * 116.92 + (i % 2) * 58.46
        circle(c, x, y + d * (x - 800) * 0.4875, 1.6, t.dots)
      }
    }
  const vignette = c.createRadialGradient(800, 470, 180, 800, 470, 936)
  vignette.addColorStop(0, t.vignette + '00')
  vignette.addColorStop(1, t.vignette + 'c9')
  c.fillStyle = vignette
  c.fillRect(0, 0, 1600, 900)
}
function status(kind: Kind, t: number) {
  const n = Math.floor(t) % 8
  switch (kind) {
    case 'limit':
      return '200 OK   ·   Kalan hak ' + (5 - (Math.floor(t) % 5)) + '/5'
    case 'throttled':
      return '429   ·   ' + (8 - n) + ' sn sonra dene'
    case 'retry':
      return '200 OK   ·   İlk denemede başarı'
    case 'breaker':
      return 'Kapalı   ·   İstek iletildi'
    case 'open':
      return 'Açık   ·   İstek durduruldu'
    default:
      return ''
  }
}
export function lines(text: string, limit: number) {
  const parts: string[] = []
  for (const word of text.trim().split(/\s+/)) {
    if (parts.length && parts.at(-1)!.length + word.length + 1 <= limit)
      parts[parts.length - 1] += ' ' + word
    else parts.push(word)
  }
  return parts
}
export function captionRows(text: string, portrait: boolean, scale = 1) {
  const rows = lines(text, Math.floor((portrait ? 33 : 72) / scale))
  const h = portrait
    ? Math.min(Math.round(49 * scale), Math.floor((196 * scale) / rows.length))
    : Math.min(Math.round(38 * scale), Math.floor((86 * scale) / rows.length))
  return { rows, h, top: (portrait ? 1508 : 890) - h * rows.length - 14 }
}
function subtitle(c: C, scene: Scene, time: number, portrait: boolean, t: Theme) {
  const cue = scene.cues?.find((u) => time >= u.from && time < u.to)
  if (!cue) return
  const x = portrait ? 450 : 800,
    w = portrait ? 780 : 1490
  const { rows, h } = captionRows(cue.text, portrait, t.captionScale)
  const y = (portrait ? 1508 : 890) - h * rows.length - 14
  c.save()
  c.fillStyle = t.captionBg + 'ed'
  c.beginPath()
  c.roundRect(x - w / 2, y, w, h * rows.length + 12, 14)
  c.fill()
  if (t.flat) {
    c.strokeStyle = t.label
    c.lineWidth = 2.5
    c.stroke()
  }
  c.font = '600 ' + Math.floor(h * 0.8) + 'px Inter'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = t.captionText
  rows.forEach((v, i) => c.fillText(v, x, y + 6 + h * (i + 0.5), w - 35))
  c.restore()
}
const toneColor = (t: Theme) => ({ idle: t.info, busy: t.info, fail: t.fail, ok: t.ok })
// Success and failure also differ by a symbol, not only by colour.
const toneMark = { idle: '', busy: '… ', fail: '✕ ', ok: '✓ ' }
// Scenes with narrator marks, and the backoff example, follow the marks instead of a loop.
export function sceneMarks(scene: Scene): Mark[] | null {
  return scene.marks?.length ? scene.marks : scene.kind === 'backoff' ? backoffMarks() : null
}
function label(scene: Scene, time: number) {
  const marks = sceneMarks(scene)
  return marks ? diagramState(marks, time).label : status(scene.kind, time)
}
// General narrator events change node states for as long as they hold.
function withStates(d: Diagram, ev: EventState | null): Diagram {
  if (!ev || !Object.keys(ev.states).length) return d
  return {
    ...d,
    nodes: d.nodes.map((n) => {
      const s = ev.states[n.id]
      return !s ? n : { ...n, state: s === 'none' ? undefined : s }
    }),
  }
}
// Where a node's body sits, for the focus ring and notes.
const bodyOf = (n: Node): P => [n[2], n[3] - 70 * n[4]]
// Focus: the rest of the diagram dims and a dashed frame surrounds the node and its label.
// The title band stays as it is.
function focusLayer(
  c: C,
  ev: EventState,
  at: Map<string, Node>,
  t: Theme,
  vertical: boolean,
  tag?: { x: number; y: number; w: number; h: number },
  list?: { x: number; y: number; w: number; h: number },
  dimFrom?: number,
) {
  const n = ev.focus && at.get(ev.focus.node)
  if (!n) return
  const s = n[4]
  let x = n[2] - 175 * s - 18,
    y = n[3] - 285 * s - 14,
    r = x + 350 * s + 36,
    b = y + 435 * s + 70
  // The label joins the frame when it sits right under the node.
  if (tag && tag.y < b + 40 && tag.y > n[3] - 40) {
    x = Math.min(x, tag.x - 14)
    r = Math.max(r, tag.x + tag.w + 14)
    b = Math.max(b, tag.y + tag.h + 20)
  }
  // So does the node's list.
  if (list) {
    x = Math.min(x, list.x - 12)
    y = Math.min(y, list.y - 12)
    r = Math.max(r, list.x + list.w + 12)
    b = Math.max(b, list.y + list.h + 12)
  }
  const w = r - x,
    h = b - y
  const top = dimFrom ?? (vertical ? 210 : 125)
  c.save()
  c.globalAlpha = 0.55 * ev.focus!.alpha
  c.fillStyle = t.bg
  c.beginPath()
  c.rect(-4000, top, 9600, 9600)
  c.roundRect(x, y, w, h, 24)
  c.fill('evenodd')
  c.globalAlpha = ev.focus!.alpha
  c.strokeStyle = t.info
  c.lineWidth = 3
  c.setLineDash([14, 10])
  c.beginPath()
  c.roundRect(x, y, w, h, 24)
  c.stroke()
  c.restore()
}
// Send: one bright packet travels the edge, with an optional tag beside it.
function sendLayer(
  c: C,
  d: Diagram,
  ev: EventState,
  at: Map<string, Node>,
  t: Theme,
  vertical: boolean,
) {
  for (const s of ev.sends) {
    const a = at.get(s.from),
      b = at.get(s.to)
    if (!a || !b) continue
    const forward = d.edges.some((e) => e.from === s.from && e.to === s.to)
    if (!forward && !d.edges.some((e) => e.from === s.to && e.to === s.from)) continue
    const [x, y] = along(track(a, b, !forward), s.u)
    const r = vertical ? 22 : 19
    if (t.flat) c.drawImage(dot(paint(t, t.info), t.label), x - r, y - r, r * 2, r * 2)
    else c.drawImage(sprite(t.info), x - r * 1.4, y - r * 1.4, r * 2.8, r * 2.8)
    if (s.text) {
      c.save()
      c.font = '700 ' + (vertical ? 26 : 22) + 'px Inter'
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      const w = c.measureText(s.text).width + 20,
        h = (vertical ? 26 : 22) + 14
      c.fillStyle = t.panel
      c.strokeStyle = t.info
      c.lineWidth = 2
      c.beginPath()
      c.roundRect(x + r + 4, y - r - h, w, h, h / 2)
      c.fill()
      c.stroke()
      c.fillStyle = t.label
      c.fillText(s.text, x + r + 14, y - r - h / 2 + 1)
      c.restore()
    }
  }
}
// Note: a callout pinned above the node, with a short pointer.
function noteLayer(
  c: C,
  d: Diagram,
  ev: EventState,
  at: Map<string, Node>,
  t: Theme,
  vertical: boolean,
  status: boolean,
) {
  const labels = nodeLabelBoxes(d, vertical, status)
  // What a note must not cover: other nodes, their labels and their lists.
  const blockers = [
    ...labels.map((b, owner) => ({ ...b, owner })),
    ...d.nodes.map((m, owner) => {
      const p = at.get(m.id)!
      return { x: p[2] - 150 * p[4], y: p[3] - 270 * p[4], w: 300 * p[4], h: 350 * p[4], owner }
    }),
    ...listBoxes(d, vertical, status).map((b) => ({ ...b, owner: b.node })),
  ]
  // Edge label pills and notes already placed are in the way too.
  const pills = [
    ...edgeLabelBoxes(d, vertical, status).map((b) => ({ ...b, owner: -3 })),
    // Group titles, as drawn in the base layer.
    ...groupBoxes(d, vertical, status).map((g) => {
      const f = groupFont(vertical)
      return {
        x: g.x + 14,
        y: g.y + 8,
        w: Math.min(g.w - 28, g.label.length * f * 0.6 + 12),
        h: f + 12,
        owner: -3,
      }
    }),
  ]
  const placed: { x: number; y: number; w: number; h: number; owner: number }[] = []
  const toneInk = { info: t.info, warn: t.warn, danger: t.fail }
  const right = vertical ? 900 : 1600
  for (const note of ev.notes) {
    const size = vertical ? 28 : 24
    const lead = Math.round(size * 1.25)
    c.font = '600 ' + size + 'px Inter'
    const rows = noteRows(c, noteIcons[note.tone] + ' ' + note.text, noteWidth)
    const w = Math.max(...rows.map((r) => c.measureText(r).width)) + 32
    const h = rows.length * lead + 18
    // Candidate places in order of preference; the first clear one wins, else the least covered.
    // ax, ay: the point the note refers to; a note further away gets a thin leader line to it.
    type Spot = { x: number; y: number; tip: 'down' | 'up' | null; ax: number; ay: number }
    const spots: Spot[] = []
    let own = -1,
      tipX = 0
    if (note.edge) {
      const a = at.get(note.edge.from),
        e = at.get(note.edge.to)
      if (!a || !e) continue
      const m = edgeMid({ x: a[2], y: a[3] }, { x: e[2], y: e[3] })
      const gap = edgeFont(vertical) / 2 + 20
      tipX = m.x
      const pill = edgeFont(vertical) / 2 + 6
      for (const k of [0, 1, 2])
        spots.push(
          { x: m.x, y: m.y - gap - h / 2 - k * (h + 14), tip: 'down', ax: m.x, ay: m.y - pill },
          { x: m.x, y: m.y + gap + h / 2 + k * (h + 14), tip: 'up', ax: m.x, ay: m.y + pill },
        )
      spots.push(
        { x: m.x + w / 2 + 40, y: m.y, tip: null, ax: m.x, ay: m.y },
        { x: m.x - w / 2 - 40, y: m.y, tip: null, ax: m.x, ay: m.y },
      )
    } else {
      const n = at.get(note.node)
      if (!n) continue
      own = d.nodes.findIndex((k) => k.id === note.node)
      const stated = d.nodes[own]?.state
      // Above the node (and its state chip), else under its own label.
      const top = stated ? n[3] - 290 * n[4] - (vertical ? 22 : 18) - 6 : n[3] - 270 * n[4]
      tipX = n[2]
      const under = labels[own].y + labels[own].h
      for (const k of [0, 1])
        spots.push(
          { x: n[2], y: top - 12 - h / 2 - k * (h + 14), tip: 'down', ax: n[2], ay: top },
          { x: n[2], y: under + 16 + h / 2 + k * (h + 14), tip: 'up', ax: n[2], ay: under + 4 },
        )
    }
    const covered = (s: Spot) => {
      let sum = 0
      for (const b of [...blockers, ...pills, ...placed]) {
        if (b.owner === own && own >= 0) continue
        const ox = Math.min(s.x + w / 2, b.x + b.w) - Math.max(s.x - w / 2, b.x)
        const oy = Math.min(s.y + h / 2 + 8, b.y + b.h) - Math.max(s.y - h / 2 - 8, b.y)
        if (ox > 0 && oy > 0) sum += ox * oy
      }
      return sum
    }
    // 16:9 diagrams breathe up to 4.4 % around the centre, which pushes a note at the edge out
    // of the frame; the margin covers that (S41).
    const margin = vertical ? 12 : 12 + 0.044 * 800
    for (const s of spots) s.x = Math.max(w / 2 + margin, Math.min(right - w / 2 - margin, s.x))
    let best = spots[0],
      least = Infinity
    for (const s of spots) {
      const v = covered(s)
      if (v < least - 1) {
        best = s
        least = v
      }
      if (v === 0) break
    }
    const { x, y } = best
    placed.push({ x: x - w / 2, y: y - h / 2, w, h, owner: -4 })
    c.save()
    c.globalAlpha = note.alpha
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const px = Math.max(x - w / 2 + 22, Math.min(x + w / 2 - 22, tipX))
    c.fillStyle = t.panel
    c.strokeStyle = toneInk[note.tone]
    c.lineWidth = note.tone === 'danger' ? 3 : 2
    c.beginPath()
    c.roundRect(x - w / 2, y - h / 2, w, h, 12)
    if (best.tip) {
      const edge = best.tip === 'up' ? y - h / 2 : y + h / 2,
        tip = best.tip === 'up' ? -12 : 12
      c.moveTo(px - 10, edge)
      c.lineTo(px, edge + tip)
      c.lineTo(px + 10, edge)
    }
    c.fill()
    c.stroke()
    // A leader line when the note had to move away from what it refers to.
    const from: [number, number] = best.tip
      ? [px, best.tip === 'up' ? y - h / 2 - 12 : y + h / 2 + 12]
      : [best.ax < x ? x - w / 2 : x + w / 2, y]
    if (Math.hypot(from[0] - best.ax, from[1] - best.ay) > 6) {
      c.beginPath()
      c.setLineDash([6, 6])
      c.moveTo(from[0], from[1])
      c.lineTo(best.ax, best.ay)
      c.stroke()
      c.setLineDash([])
      circle(c, best.ax, best.ay, 4, toneInk[note.tone])
    }
    rows.forEach((r, k) => {
      const ry = y - (rows.length * lead) / 2 + lead * (k + 0.5) + 1
      // The symbol takes the tone colour; the words stay in the label colour.
      if (k === 0) {
        const icon = noteIcons[note.tone] + ' '
        const full = c.measureText(r).width
        const iw = c.measureText(icon).width
        c.textAlign = 'left'
        c.fillStyle = toneInk[note.tone]
        c.fillText(icon, x - full / 2, ry)
        c.fillStyle = t.label
        c.fillText(r.slice(icon.length), x - full / 2 + iw, ry)
        c.textAlign = 'center'
      } else {
        c.fillStyle = t.label
        c.fillText(r, x, ry)
      }
    })
    c.restore()
  }
}
export const noteIcons = { info: 'ℹ', warn: '⚠', danger: '⛔' } as const
export const noteWidth = 520
// Greedy word wrap into at most two rows; a longer note ends with an ellipsis.
function noteRows(c: C, text: string, max: number) {
  const words = text.split(/\s+/)
  const rows: string[] = []
  let cur = ''
  for (const word of words) {
    const next = cur ? cur + ' ' + word : word
    if (c.measureText(next).width <= max || !cur) cur = next
    else {
      rows.push(cur)
      cur = word
    }
  }
  rows.push(cur)
  if (rows.length > 2) rows.splice(1, rows.length - 1, rows.slice(1).join(' ').slice(0, 38) + '…')
  return rows
}
// A counter in the top-right corner, under the other tags.
function counter(c: C, text: string, vertical: boolean, t: Theme, row: number) {
  c.save()
  c.font = '700 ' + (vertical ? 26 : 24) + 'px Inter'
  c.textAlign = 'right'
  const w = c.measureText(text).width + 32
  const x = vertical ? 870 : 1560,
    y = (vertical ? 24 : 70) + row * 52
  c.fillStyle = t.panel
  c.strokeStyle = t.info
  c.lineWidth = 2
  c.beginPath()
  c.roundRect(x - w, y, w, 42, 12)
  c.fill()
  c.stroke()
  c.fillStyle = t.label
  c.fillText(text, x - 16, y + 30)
  c.restore()
}
// Lists inside nodes: one row per table or step, with its state written out as a symbol.
// A transaction frame holds rows that commit or roll back together.
function listLayer(c: C, d: Diagram, boxes: ListBox[], ev: EventState | null, t: Theme) {
  const tone: Record<RowState, string> = {
    wait: t.label,
    run: t.info,
    done: t.ok,
    fail: t.fail,
    undo: t.warn,
  }
  for (const b of boxes) {
    const n = d.nodes[b.node]
    const l = n.list!
    const rows = listState(l, ev?.steps[n.id] ?? [])
    const { size, rowH } = b
    c.save()
    c.fillStyle = t.panel + 'f2'
    c.strokeStyle = palette[n.hue] + 'aa'
    c.lineWidth = 2
    c.beginPath()
    c.roundRect(b.x, b.y, b.w, b.h, 14)
    c.fill()
    c.stroke()
    c.textBaseline = 'middle'
    if (l.title) {
      c.font = '700 ' + size + 'px Inter'
      c.fillStyle = t.label
      c.fillText(l.title, b.x + 16, b.y + 10 + size / 2 + 4, b.w - 32)
    }
    const rowY = (r: number) => b.y + 10 + b.head + r * rowH
    if (l.tx) {
      const part = rows.slice(l.tx.from - 1, l.tx.to)
      const back = part.some((r) => r === 'undo' || r === 'fail')
      const done = part.every((r) => r === 'done')
      const color = back ? t.fail : done ? t.ok : t.info
      const y0 = rowY(l.tx.from - 1) - 3,
        y1 = rowY(l.tx.to) + 3
      c.strokeStyle = color
      c.lineWidth = 2
      c.setLineDash([10, 7])
      c.beginPath()
      c.roundRect(b.x + 7, y0, b.w - 14, y1 - y0, 9)
      c.stroke()
      c.setLineDash([])
      const text = back ? '↺ geri alındı' : done ? '✓ commit' : (l.tx.label ?? 'transaction')
      c.font = '700 ' + Math.round(size * 0.72) + 'px Inter'
      const tw = c.measureText(text).width + 16
      const tx = b.x + b.w - 14 - tw,
        ty = y0 - size * 0.36
      c.fillStyle = t.panel
      c.fillRect(tx, ty - size * 0.36, tw, size * 0.72)
      c.fillStyle = color
      c.fillText(text, tx + 8, ty + 1)
    }
    c.font = '600 ' + size + 'px Inter'
    l.rows.forEach((text, r) => {
      const state = rows[r]
      const y = rowY(r) + rowH / 2
      c.globalAlpha = state === 'wait' ? 0.62 : 1
      c.fillStyle = tone[state]
      c.fillText(rowIcons[state], b.x + 18, y + 1)
      c.fillStyle = state === 'wait' || state === 'done' ? t.label : tone[state]
      const x = b.x + 18 + size * 1.3
      const max = b.w - (x - b.x) - 16
      c.fillText(text, x, y + 1, max)
      // A rolled-back row is struck through, so it does not read as done.
      if (state === 'undo') {
        const w = Math.min(max, c.measureText(text).width)
        c.strokeStyle = tone.undo
        c.lineWidth = 2
        c.beginPath()
        c.moveTo(x, y + 1)
        c.lineTo(x + w, y + 1)
        c.stroke()
      }
    })
    c.restore()
  }
}
// Edge labels are horizontal pills on the middle of the edge. They are drawn each frame,
// after the moving dots and packets, so a dot never covers the words.
function edgePills(
  c: CanvasRenderingContext2D,
  d: Diagram,
  edges: Node[][],
  vertical: boolean,
  look: Theme,
): void {
  d.edges.forEach((e, i) => {
    if (!e.label) return
    const [a, b] = edges[i]
    const m = edgeMid({ x: a[2], y: a[3] }, { x: b[2], y: b[3] })
    const size = edgeFont(vertical)
    c.save()
    c.globalAlpha = 1
    c.font = '600 ' + size + 'px Inter'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const w = Math.min(420, c.measureText(e.label).width) + 24
    c.fillStyle = look.panel + 'e6'
    c.strokeStyle = mix(a[1], -0.2) + 'aa'
    c.lineWidth = 1.5
    c.beginPath()
    c.roundRect(m.x - w / 2, m.y - size / 2 - 6, w, size + 12, (size + 12) / 2)
    c.fill()
    c.stroke()
    c.fillStyle = look.label
    c.fillText(e.label, m.x, m.y + 1, 420)
    c.restore()
  })
}
function badge(
  c: C,
  scene: Scene,
  time: number,
  x: number,
  y: number,
  t: Theme,
  traffic?: TrafficState,
) {
  const kind = scene.kind,
    marks = sceneMarks(scene)
  const state = marks && diagramState(marks, time)
  const failed = kind === 'open' || kind === 'throttled'
  const fixed = state ? state.label : status(kind, time)
  // Narrator marks and fixed scene states come first; otherwise the traffic counts.
  const tone = state ? state.tone : fixed ? (failed ? 'fail' : 'ok') : traffic && trafficTone(traffic)
  const raw = fixed || (traffic ? trafficLabel(traffic) : '')
  if (!raw || !tone) return
  const text = toneMark[tone] + raw
  const color = toneColor(t)[tone]
  c.save()
  c.font = '600 29px Inter'
  c.textAlign = 'center'
  const w = c.measureText(text).width + 62
  c.fillStyle = t.panel
  c.strokeStyle = color
  c.lineWidth = 2
  c.beginPath()
  c.roundRect(x - w / 2, y - 31, w, 59, 25)
  c.fill()
  c.stroke()
  c.fillStyle = color
  c.fillText(text, x, y + 9)
  c.restore()
}
function marked(c: C, route: Node[][], st: DiagramState, t: Theme) {
  const n = route.length
  const at = st.pulse === null ? -1 : Math.min(n - 1, Math.floor(st.pulse * n))
  const color = toneColor(t)[st.tone]
  route.forEach(([a, b], i) => {
    const active =
      i === at || (st.pulse === null && st.tone === 'ok') || (st.tone === 'fail' && i === n - 1)
    if (!active) return
    const curve = path(a, b)
    const points = curve.getPoints(32).map((v) => [v.x, v.y] as P)
    c.save()
    c.globalAlpha = 0.85
    if (st.tone === 'fail') c.setLineDash([14, 12])
    line(c, points, color, 7)
    c.setLineDash([])
    // Arrow head in the travel direction, and a short label above the middle of the edge.
    const toClient = st.returning || st.tone === 'ok'
    const end = curve.getPointAt(toClient ? 0.12 : 0.88),
      back = curve.getPointAt(toClient ? 0.2 : 0.8)
    const angle = Math.atan2(end.y - back.y, end.x - back.x)
    c.translate(end.x, end.y)
    c.rotate(angle)
    poly(
      c,
      [
        [14, 0],
        [-12, -12],
        [-12, 12],
      ],
      color,
    )
    c.restore()
    const mid = curve.getPointAt(0.5)
    c.save()
    c.font = '700 26px Inter'
    c.textAlign = 'center'
    c.fillStyle = color
    c.fillText(
      st.tone === 'fail' ? '✕ Yanıt yok' : st.returning || st.tone === 'ok' ? '✓ Yanıt' : '→ İstek',
      mid.x,
      mid.y - 26,
    )
    c.restore()
  })
  if (st.pulse === null) return
  const local = st.pulse * n - at
  const [a, b] = route[at]
  const v = path(a, b).getPointAt(Math.max(0, Math.min(1, local)))
  glow(c, v.x, v.y, 34, color)
  glow(c, v.x, v.y, 16, mix(color, 0.32))
  circle(c, v.x, v.y, 7, '#ffffff')
}
// Code scenes put the diagram beside (16:9) or below (9:16) the code panel.
type Box = [number, number, number]
// In 9:16 the diagram sits between the panel and the captions: with captions it shrinks so
// that its lower part stays above the tallest caption (S40).
export function diagramBox(vertical: boolean, captionTop = Infinity, d?: Diagram, status = false): Box {
  if (!vertical) return [770, 150, 0.52]
  if (!d?.nodes.length) {
    const k = Math.max(0.34, Math.min(0.5, (captionTop - 790 - 20) / 1260))
    return [Math.round(450 - 450 * k), 790, Math.round(k * 1000) / 1000]
  }
  // With the diagram known, only what it draws is fitted: the parts with their state chips,
  // labels and lists, group frames and edge labels. The full-width strip under the panel is
  // used, so a chain of four is no longer drawn at half size into a quarter of the frame (S43).
  const parts = [
    ...d.nodes.map((_, i) => subjectBox(d, i, true, status)),
    ...groupBoxes(d, true, status),
    ...edgeLabelBoxes(d, true, status),
  ]
  const pad = 24
  const x0 = Math.min(...parts.map((b) => b.x)) - pad,
    y0 = Math.min(...parts.map((b) => b.y)) - pad
  const w = Math.max(...parts.map((b) => b.x + b.w)) + pad - x0,
    h = Math.max(...parts.map((b) => b.y + b.h)) + pad - y0
  const top = 790,
    bottom = Math.min(1580, captionTop - 16)
  const k = Math.max(0.34, Math.min(0.85, 860 / w, (bottom - top) / h))
  // Notes keep to the diagram's own 0–900 width, so that width stays inside the frame.
  return [
    Math.round(Math.max(0, Math.min(900 - 900 * k, 450 - (x0 + w / 2) * k))),
    Math.round(top + Math.max(0, (bottom - top - h * k) / 2) - y0 * k),
    Math.round(k * 1000) / 1000,
  ]
}
const panelRect = (vertical: boolean) =>
  vertical
    ? { x: 40, y: 330, w: 820, h: 440, font: 24, row: 34 }
    : { x: 36, y: 150, w: 740, h: 560, font: 25, row: 37 }
// The terminal panel: a title bar, then the newest lines that fit, typed as they are written.
function terminalPanel(c: C, ev: EventState, time: number, vertical: boolean, t: Theme) {
  const b = termBox(vertical)
  const ink: Record<TermTone, string> = {
    prompt: t.ok,
    cmd: '#e8edf7',
    out: '#b9c3d6',
    ask: t.warn,
    reply: '#ffffff',
    ok: t.ok,
    fail: t.fail,
  }
  c.save()
  c.fillStyle = '#0a1020f2'
  c.strokeStyle = '#2b3650'
  c.lineWidth = 2
  c.beginPath()
  c.roundRect(b.x, b.y, b.w, b.h, 18)
  c.fill()
  c.stroke()
  c.fillStyle = '#ffffff0d'
  c.beginPath()
  c.roundRect(b.x + 2, b.y + 2, b.w - 4, b.head - 4, [16, 16, 0, 0])
  c.fill()
  ;['#ff6b6b', '#ffba50', '#3ddc97'].forEach((col, i) =>
    circle(c, b.x + 26 + i * 22, b.y + b.head / 2, 6, col),
  )
  c.font = '500 ' + Math.round(b.font * 0.8) + 'px Mono'
  c.fillStyle = t.muted
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText('terminal', b.x + b.w / 2, b.y + b.head / 2)
  c.textAlign = 'left'
  c.font = '500 ' + b.font + 'px Mono'
  const blink = typingNow(ev.term) || Math.floor(time * 2) % 2 === 0
  const cw = c.measureText('M').width
  termRows(ev.term, ev.cursor, vertical).forEach((row, i) => {
    const y = b.y + b.head + 10 + i * b.row + b.row / 2
    let x = b.x + b.pad
    c.globalAlpha = row.alpha
    for (const s of row.spans) {
      c.fillStyle = ink[s.tone]
      c.font = (s.tone === 'reply' ? '700 ' : '500 ') + b.font + 'px Mono'
      c.fillText(s.text, x, y)
      x += cw * [...s.text].length
    }
    if (row.cursor && blink) {
      c.fillStyle = t.ok
      c.fillRect(x + 2, y - b.font * 0.55, cw * 0.62, b.font * 1.1)
    }
  })
  c.restore()
}
const tokenColor: Record<Token['kind'], string> = {
  plain: '#e8edf7',
  keyword: '#a382ff',
  string: '#7ee0b0',
  number: '#ffba50',
  comment: '#7d8aa3',
  key: '#7cc0ff',
  punct: '#b9c3d6',
}
export const sequenceLead = 1.5
export const nodeLabels = (scene: Pick<Scene, 'kind' | 'diagram'>) =>
  diagramFor(scene).nodes.map((n) => n.label)
function codePanel(
  c: C,
  code: Code,
  nodes: Node[],
  box: Box,
  time: number,
  vertical: boolean,
  t: Theme,
) {
  const link = activeLink(code, time)
  // Sequence mode: the code fills the frame first, then the diagram shows the linked node.
  const sequence = code.layout === 'sequence'
  const showCode = !sequence || !link || time - link.t < sequenceLead
  const r = sequence
    ? {
        ...panelRect(vertical),
        y: vertical ? 330 : 150,
        h: vertical ? 900 : 560,
        w: vertical ? 820 : 1528,
      }
    : panelRect(vertical)
  const node = link ? nodes[link.node] : undefined
  const at = node && ([box[0] + node[2] * box[2], box[1] + node[3] * box[2]] as P)
  if (showCode) {
    const all = codeLines(code.text)
    const { first, last } = windowFor(code, link?.line ?? null, vertical)
    const max = vertical ? limits.vertical : limits.horizontal
    c.save()
    c.fillStyle = '#0a1020f2'
    c.strokeStyle = '#2b3650'
    c.lineWidth = 2
    c.beginPath()
    c.roundRect(r.x, r.y, r.w, r.h, 18)
    c.fill()
    c.stroke()
    c.font = '500 ' + r.font + 'px Mono'
    c.textBaseline = 'middle'
    c.textAlign = 'left'
    const gutter = r.font * 2.4
    for (let i = first; i < last; i++) {
      const y = r.y + 22 + (i - first) * r.row + r.row / 2
      if (link?.line === i) {
        c.fillStyle = '#439cff33'
        c.fillRect(r.x + 4, y - r.row / 2, r.w - 8, r.row)
        c.fillStyle = blue
        c.fillRect(r.x + 4, y - r.row / 2, 6, r.row)
      }
      c.fillStyle = t.muted
      c.textAlign = 'right'
      c.fillText(String(i + 1), r.x + gutter - 8, y)
      c.textAlign = 'left'
      let x = r.x + gutter + 6,
        used = 0
      for (const tok of tokenize(all[i], code.lang)) {
        if (used >= max) break
        const text = used + tok.text.length > max ? tok.text.slice(0, max - used - 1) + '…' : tok.text
        used += tok.text.length
        c.fillStyle = tokenColor[tok.kind]
        c.fillText(text, x, y)
        x += c.measureText(text).width
      }
    }
    c.restore()
    if (!sequence && link && at) {
      const y = r.y + 22 + (link.line - first) * r.row + r.row / 2
      if (link.line >= first && link.line < last) {
        const from: P = vertical ? [r.x + r.w / 2, r.y + r.h] : [r.x + r.w, y]
        c.save()
        c.setLineDash([10, 9])
        line(c, [from, at], blue, 3)
        c.restore()
      }
    }
  }
  if (at && (!sequence || !showCode)) {
    c.save()
    c.strokeStyle = blue
    c.lineWidth = 5
    c.beginPath()
    c.arc(at[0], at[1] - 40 * box[2], 150 * box[2] * (node?.[4] ?? 1), 0, Math.PI * 2)
    c.stroke()
    c.restore()
  }
}
// A visible label for simulated data, top right, clear of titles and code.
// A background-coloured outline keeps labels readable where an edge runs behind them.
function haloText(c: C, text: string, x: number, y: number, ink: string, halo: string, max?: number) {
  c.save()
  c.strokeStyle = halo
  c.lineWidth = 9
  c.lineJoin = 'round'
  c.strokeText(text, x, y, max)
  c.fillStyle = ink
  c.fillText(text, x, y, max)
  c.restore()
}
function stateChip(c: C, text: string, x: number, y: number, color: string, t: Theme, big: boolean) {
  c.save()
  c.font = '700 ' + (big ? 30 : 24) + 'px Inter'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const w = c.measureText(text).width + 28,
    h = big ? 44 : 36
  c.fillStyle = t.panel
  c.strokeStyle = color
  c.lineWidth = 2
  c.beginPath()
  c.roundRect(x - w / 2, y - h / 2, w, h, h / 2)
  c.fill()
  c.stroke()
  c.fillStyle = color
  c.fillText(text, x, y + 1)
  c.restore()
}
function simTag(c: C, vertical: boolean, t: Theme) {
  tag(c, 'SİMÜLASYON · örnek veri', vertical, t, 0)
}
// A note in the top-right corner; row 1 sits under row 0.
function tag(c: C, text: string, vertical: boolean, t: Theme, row: number) {
  c.save()
  c.font = '700 ' + (vertical ? 24 : 22) + 'px Inter'
  c.textAlign = 'right'
  const w = c.measureText(text).width + 28
  const x = vertical ? 870 : 1560,
    y = (vertical ? 24 : 70) + row * 52
  c.fillStyle = t.panel
  c.strokeStyle = t.warn
  c.lineWidth = 2
  c.beginPath()
  c.roundRect(x - w, y, w, 40, 12)
  c.fill()
  c.stroke()
  c.fillStyle = t.warn
  c.fillText(text, x - 14, y + 28)
  c.restore()
}
// Events are generated once per traffic definition and reused by every frame.
const traffics = new Map<string, { segs: Segment[]; stride: number; requests: number }>()
function trafficOf(flows: NonNullable<Diagram['traffic']>) {
  const key = JSON.stringify(flows)
  let hit = traffics.get(key)
  if (!hit) {
    const segs = trafficEvents(flows)
    hit = { segs, stride: strideFor(segs), requests: flows.reduce((n, f) => n + f.count, 0) }
    if (traffics.size > 8) traffics.delete(traffics.keys().next().value!)
    traffics.set(key, hit)
  }
  return hit
}
// One glow sprite per colour, stamped for every request: the Canvas2D form of instancing.
const sprites = new Map<string, HTMLCanvasElement>()
function sprite(color: string) {
  let s = sprites.get(color)
  if (!s) {
    s = document.createElement('canvas')
    s.width = s.height = 48
    const x = s.getContext('2d')!
    const g = x.createRadialGradient(24, 24, 0, 24, 24, 24)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.22, '#ffffff')
    g.addColorStop(0.32, color)
    g.addColorStop(1, color + '00')
    x.fillStyle = g
    x.fillRect(0, 0, 48, 48)
    sprites.set(color, s)
  }
  return s
}
// Polyline with cumulative lengths, for constant-speed movement along an edge.
type Track = { pts: P[]; len: number[] }
function track(a: Node, b: Node, reverse: boolean): Track {
  const raw = (reverse ? path(b, a) : path(a, b)).getPoints(24).map((v) => [v.x, v.y] as P)
  const pts = reverse ? raw.reverse() : raw
  const len = [0]
  for (let i = 1; i < pts.length; i++)
    len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  return { pts, len }
}
function along({ pts, len }: Track, u: number): P {
  const d = u * len[len.length - 1]
  let i = 1
  while (i < len.length - 1 && len[i] < d) i++
  const f = (d - len[i - 1]) / (len[i] - len[i - 1] || 1)
  return [
    pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f,
    pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f,
  ]
}
// Viewers who ask their system to reduce motion get camera cuts and no breathing zoom.
const motionQuery =
  typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
export const reducedMotion = () => !!motionQuery?.matches
// Where the title ends, so the camera keeps the diagram below it.
function titleBottom(scene: Scene, time: number, vertical: boolean, look: Theme, nodes: number) {
  if (!vertical) return 112
  if (!nodes) return 0
  const rows = lines(scene.title, 27).length
  const step = Math.min(
    58 * look.titleScale,
    Math.floor(((label(scene, time) ? 110 : 148) * look.titleScale) / rows),
  )
  return 145 + step * (rows - 1) + 14
}
export function makeRenderer(canvas: HTMLCanvasElement) {
  const vertical = canvas.width < canvas.height
  const w = vertical ? 900 : 1600,
    h = vertical ? 1600 : 900
  const c = canvas.getContext('2d', { alpha: false })!
  const frame = document.createElement('canvas')
  frame.width = canvas.width
  frame.height = canvas.height
  const base = frame.getContext('2d', { alpha: false })!
  // The diagram and the title sit on their own transparent layers, so the camera can move the
  // diagram while the background and the title stay put.
  const sheet = () => {
    const s = document.createElement('canvas')
    s.width = canvas.width
    s.height = canvas.height
    return s
  }
  const diagramSheet = sheet(),
    headSheet = sheet()
  const dia = diagramSheet.getContext('2d')!
  const head = headSheet.getContext('2d')!
  let last = ''
  for (const ctx of [base, c, dia, head]) {
    ctx.scale(canvas.width / w, canvas.height / h)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
  }
  const draw = (scene: Scene, index: number, time: number, thumb = false, demoFrame?: DemoFrame) => {
    if (scene.demo) {
      const look = theme(scene.look)
      c.fillStyle = look.captionBg
      c.fillRect(0, 0, w, h)
      if (!thumb) {
        c.textAlign = 'left'
        c.font = '700 ' + (vertical ? 43 : 48) + 'px Manrope'
        c.fillStyle = look.title
        c.fillText(scene.title, vertical ? 40 : 64, vertical ? 122 : 87, w - (vertical ? 80 : 128))
      }
      if (demoFrame) {
        const { image, width, height } = demoFrame
        const camera = cameraFrame(width, height, demoTime(scene.demo, time), scene.demo.camera)
        // The lower band is reserved for subtitles in both output formats.
        const area = thumb
          ? { x: 0, y: 0, w, h }
          : vertical
            ? { x: 30, y: 174, w: 840, h: 1090 }
            : { x: 64, y: 116, w: 1472, h: 647 }
        const scale = Math.min(area.w / camera.w, area.h / camera.h)
        const drawW = camera.w * scale
        const drawH = camera.h * scale
        c.drawImage(
          image,
          camera.x,
          camera.y,
          camera.w,
          camera.h,
          area.x + (area.w - drawW) / 2,
          area.y + (area.h - drawH) / 2,
          drawW,
          drawH,
        )
      }
      if (!thumb) subtitle(c, scene, time, vertical, look)
      return
    }
    const marks = sceneMarks(scene)
    const events = marks && hasEvents(marks) ? eventState(marks, time) : null
    const d = withStates(diagramFor(scene), events)
    const look = theme(scene.look)
    // A slow or failed node takes the theme's warning or failure colour.
    const hueOf = (n: DiagramNode) =>
      n.state === 'fail'
        ? look.fail
        : n.state === 'slow'
          ? look.warn
          : n.state === 'ok'
            ? look.ok
            : palette[n.hue]
    const flat: Node[] = d.nodes.map((n) => [n.item, hueOf(n), n.x, n.y, n.scale, n.label])
    const status = !!label(scene, time) || !!d.traffic?.length
    const nodes: Node[] = vertical
      ? positions(d, true, status).map((v, i) => [
          flat[i][0],
          flat[i][1],
          v.x,
          v.y,
          v.scale,
          flat[i][5],
        ])
      : flat
    const tuned = vertical && tunedPortrait(d)
    const at = new Map(d.nodes.map((n, i) => [n.id, nodes[i]]))
    const edges = d.edges.map((e) => [at.get(e.from)!, at.get(e.to)!])
    const cut = d.edges.map((e) => !!e.blocked)
    const code = scene.code?.text.trim() ? scene.code : null
    // A scene with terminal lines puts them where the code panel would be (S36).
    const terminal = !code && !!marks?.some((m) => m.type === 'term')
    const captionTop = scene.cues?.length
      ? Math.min(...scene.cues.map((u) => captionRows(u.text, true, look.captionScale).top))
      : Infinity
    const box = (code || terminal) && !thumb ? diagramBox(vertical, captionTop, d, status) : null
    const key = JSON.stringify([
      scene.kind,
      scene.title,
      index,
      thumb,
      document.fonts.status,
      box,
      scene.look,
      scene.diagram ?? null,
      events?.states ?? null,
    ])
    if (last !== key) {
      last = key
      for (const s of [dia, head]) {
        s.save()
        s.setTransform(1, 0, 0, 1, 0, 0)
        s.clearRect(0, 0, canvas.width, canvas.height)
        s.restore()
      }
      base.save()
      if (vertical) {
        base.save()
        base.translate(-970, 0)
        base.scale(1.78, 1.78)
        background(base, look)
        base.restore()
      } else background(base, look)
      base.restore()
      dia.save()
      if (thumb) {
        dia.translate(-40, 10)
        dia.scale(1.05, 1.05)
      }
      if (box) {
        dia.translate(box[0], box[1])
        dia.scale(box[2], box[2])
      }
      // The light look puts the whole system on one board (S55).
      if (look.flat && nodes.length > 1 && !box) {
        // In 9:16 the labels sit beside the parts, so the board takes the full width.
        const x0 = vertical ? 36 : Math.min(...nodes.map((n) => n[2] - 175 * n[4])) - 30,
          x1 = vertical ? 864 : Math.max(...nodes.map((n) => n[2] + 175 * n[4])) + 30,
          y0 = Math.min(...nodes.map((n) => n[3] - 200 * n[4])) - 40,
          y1 = Math.max(...nodes.map((n) => n[3] + 134 * n[4] + 60)) + 30
        board(
          dia,
          x0,
          Math.max(vertical ? 200 : 126, y0),
          x1 - x0,
          y1 - Math.max(vertical ? 200 : 126, y0),
          groundOf(look)!,
        )
      }
      // Groups sit behind everything else in the diagram.
      for (const g of groupBoxes(d, vertical, !!label(scene, time) || !!d.traffic?.length)) {
        const col = palette[g.hue]
        dia.save()
        dia.globalAlpha = 1
        dia.fillStyle = col + (g.depth ? '14' : '0d')
        dia.strokeStyle = col + '8c'
        dia.lineWidth = 2.5
        dia.setLineDash([12, 9])
        dia.beginPath()
        dia.roundRect(g.x, g.y, g.w, g.h, 22)
        dia.fill()
        dia.stroke()
        dia.setLineDash([])
        if (!thumb) {
          dia.font = '700 ' + groupFont(vertical) + 'px Inter'
          dia.textAlign = 'left'
          haloText(dia, g.label, g.x + 20, g.y + groupFont(vertical) + 12, col, look.bg, g.w - 40)
        }
        dia.restore()
      }
      edges.forEach(([a, b], i) => {
        dia.globalAlpha = cut[i] ? 0.13 : 1
        link(dia, a, b, 0, true, look.flat ? look.label : '', look.flat === 'light')
      })
      dia.globalAlpha = 1
      nodes.forEach((n, i) => {
        dia.globalAlpha = d.nodes[i].faded ? 0.37 : 1
        device(dia, n, thumb || vertical, look.label, look.bg, groundOf(look))
        if (vertical) {
          dia.textAlign = 'center'
          dia.fillStyle = look.label
          dia.font = '600 37px Inter'
          // Derived layouts put the label under each node; the tuned preset layouts keep theirs.
          const say = (x: number, y: number, max: number) =>
            haloText(dia, n[5], x, y, look.label, look.bg, max)
          if (!tuned) say(n[2], n[3] + 150 * n[4] + 30, 260)
          else if (nodes.length === 1) say(450, 1180, 340)
          else if (nodes.length === 4 && i >= 2) say(n[2], n[3] + 135, 300)
          else say(n[2] < 450 ? 661 : 226, n[3] - 32, 340)
        }
        const state = d.nodes[i].state
        // The state is also written out, so it does not rest on colour alone.
        if (state && !thumb) {
          dia.globalAlpha = 1
          stateChip(dia, stateNames[state], n[2], n[3] - 290 * n[4], n[1], look, vertical)
        }
      })
      dia.restore()
      if (vertical) {
        head.save()
        head.textAlign = 'center'
        head.font = '500 29px Mono'
        head.fillStyle = look.number
        head.fillText('—  ' + pad(index + 1) + '  —', 450, 97)
        head.fillStyle = look.title
        head.font = '800 52px Manrope'
        const rows = lines(scene.title, 27),
          step = Math.min(
            58 * look.titleScale,
            Math.floor(((label(scene, time) ? 110 : 148) * look.titleScale) / rows.length),
          )
        head.font = '800 ' + step * 0.88 + 'px Manrope'
        rows.forEach((r, i) => head.fillText(r, 450, (nodes.length ? 145 : 687) + step * i, 802))
        head.restore()
      } else if (scene.kind === 'text') {
        if (!look.flat) glow(head, 800, 435, 510, blue, 0.16)
        head.fillStyle = look.number
        head.fillRect(750, 300, 100, 7)
        head.fillStyle = look.title
        head.textAlign = 'center'
        head.font = '700 ' + Math.round(76 * look.titleScale) + 'px Manrope'
        const parts =
          scene.title.length > 30
            ? scene.title.replace(/^(.{12,34})\s/, '$1\n').split('\n')
            : [scene.title]
        parts.forEach((p, i) => head.fillText(p, 800, 450 + i * 100, 1400))
      } else if (!thumb) {
        head.textAlign = 'left'
        head.font = '600 36px Mono'
        head.fillStyle = look.number
        head.fillText(pad(index + 1), 65, 98)
        head.fillStyle = look.rule
        head.fillRect(135, 65, 2.5, 41)
        head.font = '700 ' + Math.round(45 * look.titleScale) + 'px Manrope'
        head.fillStyle = look.title
        head.fillText(scene.title || 'Başlıksız sahne', 166, 101, nodes.length === 4 ? 860 : 1320)
      }
    }
    // Camera direction (S26): a zoom on the diagram layer only, inside the stage.
    const shots = cameraShots(
      marks ?? undefined,
      d.nodes.map((n) => n.id),
      { follow: !!d.camera?.follow, code },
    )
    const jump = !!d.camera?.cut || reducedMotion()
    const room = cameraRoom(vertical, !!box, titleBottom(scene, time, vertical, look, nodes.length))
    let view: View | null = null
    if (shots.length) {
      const index = new Map(d.nodes.map((n, i) => [n.id, i]))
      const v = viewAt(
        shots,
        marks ?? undefined,
        time,
        (s) =>
          frameView(
            s.node === null ? null : subjectBox(d, index.get(s.node)!, vertical, status),
            s.zoom,
            room,
          ),
        restView(room.viewport),
        jump,
      )
      if (!isRest(v, room.viewport)) view = v
    }
    c.save()
    const zoom =
      thumb || vertical || d.camera?.breathe === false || shots.length || jump
        ? 1
        : 1 + 0.022 * (1 - Math.cos((2 * Math.PI * time) / scene.seconds))
    c.translate(800, 450)
    c.scale(zoom, zoom)
    c.translate(-800, -450)
    c.drawImage(frame, 0, 0, w, h)
    // The box (code scenes) or the thumbnail framing, around the camera move.
    const outer: Box | null = box ?? (thumb ? [-40, 10, 1.05] : null)
    if (view) {
      const r = restView(room.viewport),
        s = room.stage
      c.save()
      if (outer) {
        c.translate(outer[0], outer[1])
        c.scale(outer[2], outer[2])
      }
      c.beginPath()
      c.rect(s.x, s.y, s.w, s.h)
      c.clip()
      c.translate(r.x, r.y)
      c.scale(view.z, view.z)
      c.translate(-view.x, -view.y)
      if (outer) {
        c.scale(1 / outer[2], 1 / outer[2])
        c.translate(-outer[0], -outer[1])
      }
    }
    c.drawImage(diagramSheet, 0, 0, w, h)
    if (box) {
      c.save()
      c.translate(box[0], box[1])
      c.scale(box[2], box[2])
    }
    if (!thumb && marks && hasLegacy(marks) && edges.length) {
      // Follow one route through stable nodes: the first edge and any edge that continues it.
      const route = edges.filter((e, i) => i === 0 || (e[0] === edges[i - 1][1] && !cut[i]))
      marked(c, route, diagramState(marks, time), look)
    } else if (!thumb && !d.traffic?.length && !events)
      edges.forEach(([a, b], i) => {
        if (cut[i]) return
        link(c, a, b, time + i * 0.24, false, look.flat ? look.label : '', look.flat === 'light')
      })
    let traffic: TrafficState | undefined,
      stride = 1
    if (d.traffic?.length && !thumb) {
      const forward = new Set(d.edges.map((e) => e.from + '>' + e.to))
      const tracks = d.traffic.map((f) =>
        f.route
          .slice(1)
          .map((v, k) => track(at.get(f.route[k])!, at.get(v)!, !forward.has(f.route[k] + '>' + v))),
      )
      const tr = trafficOf(d.traffic)
      stride = tr.stride
      traffic = trafficState(tr.segs, tr.requests, time, stride)
      const r = vertical ? 15 : 13
      for (const p of traffic.packets) {
        const f = d.traffic[p.flow]
        const color =
          p.phase === 'ok'
            ? look.ok
            : p.phase === 'fail'
              ? look.fail
              : f.hue
                ? palette[f.hue]
                : look.info
        const [x, y] = along(tracks[p.flow][p.edge], p.u)
        c.globalAlpha = Math.max(0, Math.min(1, p.alpha))
        if (look.flat)
          c.drawImage(dot(paint(look, color), look.label), x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6)
        else c.drawImage(sprite(color), x - r, y - r, r * 2, r * 2)
      }
      c.globalAlpha = 1
    }
    const lists = d.nodes.some((n) => n.list) ? listBoxes(d, vertical, status) : []
    if (lists.length) listLayer(c, d, lists, events, look)
    if (events?.focus && !thumb) {
      const i = d.nodes.findIndex((n) => n.id === events.focus!.node)
      focusLayer(
        c,
        events,
        at,
        look,
        vertical,
        labelBoxes(d, vertical, status)[i],
        lists.find((b) => b.node === i),
        // Under the camera, the dimming starts where the stage does.
        view ? view.y + (room.stage.y - restView(room.viewport).y) / view.z : undefined,
      )
    }
    if (!thumb) edgePills(c, d, edges, vertical, look)
    // The narrated packet is the subject, so it passes over the edge labels.
    if (events && !thumb) sendLayer(c, d, events, at, look, vertical)
    if (events && !thumb) noteLayer(c, d, events, at, look, vertical, status)
    if (nodes.length < 2 && !thumb && !look.flat) {
      const x = 800 + Math.sin(time * 1.6) * 200
      glow(c, x, 405, 260, green, 0.07)
    }
    if (box) c.restore()
    if (view) c.restore()
    c.drawImage(headSheet, 0, 0, w, h)
    c.restore()
    if (!thumb) {
      // The code link points at the node where the camera shows it.
      const seen: Node[] = view
        ? nodes.map((n) => {
            const [x, y] = project([n[2], n[3]], view!, room.viewport)
            return [n[0], n[1], x, y, n[4] * view!.z, n[5]]
          })
        : nodes
      if (code && box) codePanel(c, code, seen, box, time, vertical, look)
      if (terminal && box && events) terminalPanel(c, events, time, vertical, look)
      if (scene.sim) simTag(c, vertical, look)
      if (stride > 1)
        tag(
          c,
          'Örnekleme · her ' + stride + ' istekten 1’i çiziliyor',
          vertical,
          look,
          scene.sim ? 1 : 0,
        )
      events?.counts
        .slice(0, 3)
        .forEach((k, i) =>
          counter(
            c,
            k.label + ' · ' + k.shown.toLocaleString('tr-TR'),
            vertical,
            look,
            i + (scene.sim ? 1 : 0) + (stride > 1 ? 1 : 0),
          ),
        )
      if (events?.frozen && !hasLegacy(marks!)) tag(c, '❚❚ Donduruldu', vertical, look, 3)
      badge(c, scene, time, w / 2, vertical ? 275 : 739, look, traffic)
      subtitle(c, scene, time, vertical, look)
    }
  }
  // S48: the cold open shows its scene from the chosen moment, with its own captions, and asks
  // the question that leads back to the beginning.
  return (scene: Scene, index: number, time: number, thumb = false, demoFrame?: DemoFrame) => {
    if (!scene.hook) return draw(scene, index, time, thumb, demoFrame)
    draw(
      { ...scene, cues: undefined, seconds: scene.hook.length },
      index,
      time + scene.hook.from,
      thumb,
      demoFrame,
    )
    if (thumb) return
    const look = theme(scene.look)
    subtitle(c, scene, time, vertical, look)
    const left = scene.seconds - time
    if (left < hookFade) {
      const k = Math.min(1, (hookFade - left) / 0.25)
      c.save()
      c.globalAlpha = 0.72 * k
      c.fillStyle = look.bg
      c.fillRect(0, 0, w, h)
      c.globalAlpha = k
      c.font = '800 ' + (vertical ? 64 : 76) + 'px Manrope'
      c.textAlign = 'center'
      c.fillStyle = look.title
      c.fillText(hookLine, w / 2, h / 2 + 24, w - 80)
      c.restore()
    }
  }
}
