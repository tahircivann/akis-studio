// S55: the light isometric look. Flat three-tone blocks on a pale ground, the way an infographic
// plate shows a system: top face light, left face the part's colour, right face darker. No glow,
// no gradients, every part ringed in a darker shade of its own colour. Pure Canvas2D, so it is as
// deterministic as the rest of the renderer.
import { type Item } from './diagram.ts'

type C = CanvasRenderingContext2D
type P = [number, number]

// The isometric projection: x runs down-right, y down-left, z up. Axes at 30 degrees.
const cos30 = Math.cos(Math.PI / 6)
export const iso = (x: number, y: number, z: number, lift = 0): P => [
  (x - y) * cos30,
  (x + y) * 0.5 - z + lift,
]

const hex = (s: string) => {
  const v = s.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16))
}
export function blend(a: string, b: string, t: number) {
  const x = hex(a),
    y = hex(b)
  return (
    '#' +
    x
      .map((v, i) =>
        Math.round(v + (y[i] - v) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
// The three tones of a face and its outline, all from one base colour.
const shadowInk = '#231a2c'
export const tones = (col: string) => ({
  top: blend(col, '#fffaf0', 0.32),
  left: col,
  right: blend(col, shadowInk, 0.24),
  edge: blend(col, shadowInk, 0.5),
})
// Saturated neon hues read badly on a pale ground; these keep the hue and drop the glare.
const calm: Record<string, string> = {
  '#439cff': '#5b8fd1',
  '#a382ff': '#8b80d6',
  '#38e7b5': '#5aa68c',
  '#ff605e': '#e0604a',
  '#ffba50': '#e2ac48',
}
export const calmHue = (col: string) => calm[col.toLowerCase()] ?? col

function face(c: C, p: P[], fill: string, edge: string, width = 2) {
  c.beginPath()
  p.forEach(([x, y]) => c.lineTo(x, y))
  c.closePath()
  c.fillStyle = fill
  c.fill()
  c.strokeStyle = edge
  c.lineWidth = width
  c.lineJoin = 'round'
  c.stroke()
}

type Look = ReturnType<typeof tones>

// The surfaces the parts stand on. The light set is the default; a dark ground keeps the
// parts' own vivid colours, since they no longer glare.
export type Ground = {
  plate: string
  boardTop: string
  boardLine: string
  boardSide: string
  strataA: string
  strataB: string
  shadow: string
  calm: boolean
}
export const lightGround: Ground = {
  plate: '#fbf8f1',
  boardTop: '#ebe5d8',
  boardLine: '#d3c8b3',
  boardSide: '#d9cfbb',
  strataA: '#b6a68a',
  strataB: '#cbbfa6',
  shadow: '#3a2f1f2e',
  calm: true,
}
export const darkGround: Ground = {
  plate: '#16213b',
  boardTop: '#111a30',
  boardLine: '#25365c',
  boardSide: '#0c1426',
  strataA: '#1e2c4c',
  strataB: '#172340',
  shadow: '#00000099',
  calm: false,
}
// An axis-aligned block: its two visible sides and its top.
function block(
  c: C,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  t: Look,
  lift: number,
) {
  const p = (a: number, b: number, e: number) => iso(a, b, e, lift)
  face(
    c,
    [p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x, y + d, z + h)],
    t.left,
    t.edge,
  )
  face(
    c,
    [p(x + w, y, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x + w, y, z + h)],
    t.right,
    t.edge,
  )
  face(
    c,
    [p(x, y, z + h), p(x + w, y, z + h), p(x + w, y + d, z + h), p(x, y + d, z + h)],
    t.top,
    t.edge,
  )
}
// A centred block, the common case.
const centred = (c: C, w: number, d: number, z: number, h: number, t: Look, lift: number) =>
  block(c, -w / 2, -d / 2, z, w, d, h, t, lift)

// An upright cylinder: a flat side split into a lit and a shaded half, and a light top.
function cylinder(c: C, r: number, z: number, h: number, t: Look, lift: number) {
  const [cx, cy] = iso(0, 0, z, lift)
  const rx = r * cos30 * Math.SQRT2,
    ry = r * 0.5 * Math.SQRT2
  const top = cy - h
  const side = () => {
    c.beginPath()
    c.moveTo(cx - rx, top)
    c.lineTo(cx - rx, cy)
    c.ellipse(cx, cy, rx, ry, 0, Math.PI, 0, true)
    c.lineTo(cx + rx, top)
    c.closePath()
  }
  c.save()
  side()
  c.fillStyle = t.left
  c.fill()
  c.save()
  c.beginPath()
  c.rect(cx, top - ry, rx + 4, h + ry * 2 + 4)
  c.clip()
  side()
  c.fillStyle = t.right
  c.fill()
  c.restore()
  side()
  c.lineWidth = 2
  c.strokeStyle = t.edge
  c.stroke()
  c.beginPath()
  c.ellipse(cx, top, rx, ry, 0, 0, Math.PI * 2)
  c.fillStyle = t.top
  c.fill()
  c.stroke()
  c.restore()
}
// Strokes drawn on a face, in world coordinates, so they stay on it.
function mark(c: C, pts: P[], color: string, width = 3) {
  c.beginPath()
  pts.forEach(([x, y]) => c.lineTo(x, y))
  c.strokeStyle = color
  c.lineWidth = width
  c.lineCap = 'round'
  c.stroke()
}

// Where the part stands: a pale plate with a dashed outline, like a station on a map.
function plate(c: C, lift: number, ink: string, g: Ground) {
  const s = 74
  const pts = [iso(-s, -s, 0, lift), iso(s, -s, 0, lift), iso(s, s, 0, lift), iso(-s, s, 0, lift)]
  c.save()
  face(c, pts, g.plate, '#00000000', 0)
  c.setLineDash([9, 8])
  c.strokeStyle = ink + '55'
  c.lineWidth = 2
  c.beginPath()
  pts.forEach(([x, y]) => c.lineTo(x, y))
  c.closePath()
  c.stroke()
  c.restore()
}

// One part of the system, centred on the origin, about as large as the glowing device it replaces.
export function isoDevice(c: C, type: Item, col: string, ink: string, g: Ground = lightGround) {
  c.save()
  c.scale(isoScale, isoScale)
  drawPart(c, type, col, ink, g)
  c.restore()
}
// Parts are modelled at this size and drawn a third larger, inside the glowing device's frame.
const isoScale = 1.35
function drawPart(c: C, type: Item, col: string, ink: string, g: Ground) {
  const lift = 20
  const t = tones(g.calm ? calmHue(col) : col)
  const light = blend(t.top, '#ffffff', 0.55)
  plate(c, lift, ink, g)
  if (type === 'rack') {
    for (let i = 0; i < 3; i++) {
      const z = 6 + i * 52
      centred(c, 116, 116, z, 46, t, lift)
      // Status lights on the left face, a vent on the right one.
      for (let j = 0; j < 3; j++) {
        const [x, y] = iso(-40 + j * 16, 58, z + 23, lift)
        c.beginPath()
        c.arc(x, y, 4, 0, Math.PI * 2)
        c.fillStyle = j === 0 ? light : t.top
        c.fill()
      }
      mark(c, [iso(58, -30, z + 23, lift), iso(58, 34, z + 23, lift)], t.edge, 3)
    }
  } else if (type === 'data') {
    for (let i = 0; i < 3; i++) cylinder(c, 70, 6 + i * 50, 42, t, lift)
  } else if (type === 'redis') {
    for (let i = 0; i < 3; i++) centred(c, 128, 128, 6 + i * 34, 26, t, lift)
    const z = 6 + 2 * 34 + 26
    mark(
      c,
      [iso(-18, -30, z, lift), iso(4, -4, z, lift), iso(-10, 8, z, lift), iso(16, 34, z, lift)],
      light,
      6,
    )
  } else if (type === 'queue') {
    block(c, -100, -34, 0, 200, 68, 14, tones('#b8ae9c'), lift)
    for (let i = 0; i < 4; i++) block(c, -88 + i * 46, -18, 14, 34, 36, 34, t, lift)
  } else if (type === 'load') {
    centred(c, 140, 140, 6, 34, t, lift)
    const z = 40
    mark(c, [iso(50, 0, z, lift), iso(0, 0, z, lift)], light, 7)
    mark(c, [iso(0, 0, z, lift), iso(-46, -40, z, lift)], light, 7)
    mark(c, [iso(0, 0, z, lift), iso(-46, 40, z, lift)], light, 7)
  } else if (type === 'worker') {
    centred(c, 120, 110, 6, 84, t, lift)
    block(c, 14, -40, 90, 28, 28, 52, t, lift)
    const [x, y] = iso(-10, 55, 48, lift)
    c.beginPath()
    c.arc(x, y, 18, 0, Math.PI * 2)
    c.strokeStyle = light
    c.lineWidth = 6
    c.stroke()
  } else if (type === 'laptop' || type === 'terminal') {
    const screen = type === 'laptop' ? 96 : 124
    centred(c, 150, 104, 6, 10, t, lift)
    block(c, -75, -56, 16, 150, 10, screen, t, lift)
    // The screen is the face toward the viewer: a dark glass with a short code mark.
    const z = 16
    const glass = [
      iso(-66, -46, z + 8, lift),
      iso(66, -46, z + 8, lift),
      iso(66, -46, z + screen - 8, lift),
      iso(-66, -46, z + screen - 8, lift),
    ]
    face(c, glass, '#2a2f3a', t.edge)
    const m = z + screen / 2
    if (type === 'laptop') {
      mark(
        c,
        [iso(-30, -46, m + 16, lift), iso(-46, -46, m, lift), iso(-30, -46, m - 16, lift)],
        light,
        5,
      )
      mark(c, [iso(30, -46, m + 16, lift), iso(46, -46, m, lift), iso(30, -46, m - 16, lift)], light, 5)
      mark(c, [iso(8, -46, m + 20, lift), iso(-8, -46, m - 20, lift)], light, 5)
    } else {
      mark(
        c,
        [iso(-50, -46, m + 26, lift), iso(-34, -46, m + 14, lift), iso(-50, -46, m + 2, lift)],
        light,
        5,
      )
      mark(c, [iso(-26, -46, m - 4, lift), iso(4, -46, m - 4, lift)], light, 5)
    }
  } else if (type === 'user') {
    const [x, y] = iso(0, 0, 0, lift)
    c.save()
    c.lineWidth = 2
    c.strokeStyle = t.edge
    c.beginPath()
    c.moveTo(x - 46, y)
    c.lineTo(x - 30, y - 120)
    c.quadraticCurveTo(x, y - 140, x + 30, y - 120)
    c.lineTo(x + 46, y)
    c.closePath()
    c.fillStyle = t.left
    c.fill()
    c.stroke()
    c.beginPath()
    c.moveTo(x, y - 134)
    c.lineTo(x + 30, y - 120)
    c.lineTo(x + 46, y)
    c.lineTo(x, y)
    c.closePath()
    c.fillStyle = t.right
    c.fill()
    c.beginPath()
    c.arc(x, y - 170, 32, 0, Math.PI * 2)
    c.fillStyle = t.top
    c.fill()
    c.stroke()
    c.restore()
  } else if (type === 'lock') {
    const [x, y] = iso(0, 0, 96, lift)
    c.beginPath()
    c.arc(x, y + 6, 40, Math.PI, 0)
    c.strokeStyle = t.edge
    c.lineWidth = 14
    c.stroke()
    c.strokeStyle = t.top
    c.lineWidth = 8
    c.stroke()
    centred(c, 110, 70, 6, 92, t, lift)
    const [kx, ky] = iso(0, 35, 50, lift)
    c.beginPath()
    c.arc(kx, ky - 6, 9, 0, Math.PI * 2)
    c.fillStyle = t.edge
    c.fill()
    mark(
      c,
      [
        [kx, ky],
        [kx, ky + 18],
      ],
      t.edge,
      7,
    )
  } else if (type === 'clock') {
    cylinder(c, 76, 6, 28, t, lift)
    const z = 34
    const [x, y] = iso(0, 0, z, lift)
    c.save()
    c.translate(x, y)
    c.scale(1, 0.58)
    c.strokeStyle = t.edge
    c.lineCap = 'round'
    c.lineWidth = 6
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, -64)
    c.moveTo(0, 0)
    c.lineTo(46, 0)
    c.stroke()
    c.restore()
  } else if (type === 'file') {
    for (let i = 0; i < 3; i++)
      block(c, -46 - i * 6, -60 + i * 6, 6 + i * 16, 92, 120, 12, i === 2 ? tones(light) : t, lift)
    const z = 6 + 2 * 16 + 12
    for (let j = 0; j < 3; j++)
      mark(c, [iso(-44, -36 + j * 26, z, lift), iso(22, -36 + j * 26, z, lift)], t.edge, 3)
  } else if (type === 'cloud') {
    const [x, y] = iso(0, 0, 70, lift)
    c.save()
    c.lineWidth = 2.5
    c.strokeStyle = t.edge
    c.fillStyle = blend(t.top, '#ffffff', 0.4)
    c.beginPath()
    for (const [dx, dy, r] of [
      [-56, 10, 42],
      [-10, -18, 56],
      [48, 4, 44],
      [0, 22, 46],
    ] as const)
      (c.moveTo(x + dx + r, y + dy), c.arc(x + dx, y + dy, r, 0, Math.PI * 2))
    c.stroke()
    c.fill()
    c.restore()
  } else centred(c, 120, 120, 6, 96, t, lift)
}

// The board the whole system sits on: a pale plate with a cut edge showing its layers.
export function board(c: C, x: number, y: number, w: number, h: number, g: Ground = lightGround) {
  const r = 30,
    depth = 26
  c.save()
  c.shadowColor = g.shadow
  c.shadowBlur = 40
  c.shadowOffsetY = 22
  c.fillStyle = g.boardSide
  c.beginPath()
  c.roundRect(x, y + depth, w, h, r)
  c.fill()
  c.restore()
  // The cut edge: soil-coloured layers under the surface.
  c.save()
  c.beginPath()
  c.roundRect(x, y + depth, w, h, r)
  c.clip()
  c.fillStyle = g.strataA
  c.fillRect(x, y + h + depth - 12, w, 12)
  c.fillStyle = g.strataB
  c.fillRect(x, y + h + depth - 22, w, 10)
  c.restore()
  c.fillStyle = g.boardTop
  c.strokeStyle = g.boardLine
  c.lineWidth = 2
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
  c.stroke()
}

// The pale ground with a faint isometric dot lattice.
export function ground(c: C, bg: string, dots: string, w: number, h: number) {
  c.fillStyle = bg
  c.fillRect(0, 0, w, h)
  c.fillStyle = dots
  const step = 46
  for (let row = 0, y = 12; y < h + step; row++, y += step * 0.5)
    for (let x = (row % 2) * step * cos30; x < w + step; x += step * 2 * cos30) {
      c.beginPath()
      c.arc(x, y, 1.6, 0, Math.PI * 2)
      c.fill()
    }
}

// A request on the move: a solid dot with an ink ring instead of a glow.
const dotSprites = new Map<string, HTMLCanvasElement>()
export function dot(color: string, ink: string) {
  const key = color + ink
  let s = dotSprites.get(key)
  if (!s) {
    s = document.createElement('canvas')
    s.width = s.height = 48
    const x = s.getContext('2d')!
    x.beginPath()
    x.arc(24, 24, 15, 0, Math.PI * 2)
    x.fillStyle = color
    x.fill()
    x.lineWidth = 4
    x.strokeStyle = ink
    x.stroke()
    x.beginPath()
    x.arc(19, 19, 4.5, 0, Math.PI * 2)
    x.fillStyle = '#ffffffaa'
    x.fill()
    dotSprites.set(key, s)
  }
  return s
}
