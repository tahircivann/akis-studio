// A narration read sentence by sentence by a synthetic voice (Voicebox, S47) → the scene's
// sound, captions and timing. Each sentence is spoken on its own, so where it starts and ends
// in the joined sound is known exactly: captions land on the speech, and every animation moves
// with the sentence it was placed for. Nothing here touches the network.
import type { Cue, Scene } from './model.ts'
import type { Mark } from './marks.ts'
import { cuesFromText, sentences, type Span } from './script.ts'

export const lead = 0.3
export const gap = 0.45
export const tail = 0.7

// Lengths of the spoken sentences → where each one sits in the joined sound.
export function timeline(lengths: number[]) {
  const spans: Span[] = []
  let t = lead
  for (const len of lengths) {
    spans.push({ from: round(t), to: round(t + len) })
    t += len + gap
  }
  const end = spans.length ? spans[spans.length - 1].to : 0
  // Scenes last whole seconds (model.ts).
  const seconds = Math.min(600, Math.max(1, Math.ceil(end + tail)))
  return { spans, seconds }
}
const round = (n: number) => Math.round(n * 1000) / 1000

// Where the narration planned each sentence: an even reading pace over the old length, which
// is how the draft placed its animations (animate.ts `when`).
export function planned(text: string, seconds: number) {
  const list = sentences(text)
  const low = text
  let from = 0
  return list.map((s) => {
    const at = Math.max(0, low.indexOf(s, from))
    from = at + s.length
    return Math.min(seconds, 0.3 + (at / Math.max(1, low.length)) * seconds)
  })
}

// Old time → new time, straight between the anchors: scene start, each sentence start, scene end.
export function warp(from: number[], to: number[], oldSeconds: number, newSeconds: number) {
  const pts: [number, number][] = [[0, 0]]
  from.forEach((f, i) => {
    const last = pts[pts.length - 1]
    // Anchors must climb on both sides, or the map would fold back.
    if (f > last[0] + 1e-6 && to[i] > last[1] + 1e-6 && f < oldSeconds && to[i] < newSeconds)
      pts.push([f, to[i]])
  })
  pts.push([Math.max(oldSeconds, pts[pts.length - 1][0] + 1e-3), newSeconds])
  return (t: number) => {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]]
      if (t <= b[0]) return a[1] + ((t - a[0]) / (b[0] - a[0])) * (b[1] - a[1])
    }
    return newSeconds
  }
}

const tenth = (n: number) => Math.round(n * 10) / 10

// Animations and traffic moved from one set of sentence starts to another.
function retime(scene: Scene, from: number[], to: number[], seconds: number) {
  const map = warp(from, to, scene.seconds, seconds)
  const marks: Mark[] | undefined = scene.marks?.map((m) => ({
    ...m,
    t: Math.min(seconds - 0.1, Math.max(0, tenth(map(m.t)))),
  }))
  const diagram = scene.diagram?.traffic?.length
    ? {
        ...scene.diagram,
        traffic: scene.diagram.traffic.map((f) => ({
          ...f,
          start: Math.min(seconds - 0.1, Math.max(0, tenth(map(f.start)))),
        })),
      }
    : scene.diagram
  return { ...(marks ? { marks } : {}), ...(diagram ? { diagram } : {}) }
}

// Where the scene's animations were placed, sentence by sentence: the speech they were last
// locked to, else the even reading pace the draft used. Null when the text no longer matches.
export function basisOf(scene: Pick<Scene, 'notes' | 'seconds' | 'said'>): number[] | null {
  const count = sentences(scene.notes).length
  if (!count) return null
  if (scene.said) return scene.said.length === count ? scene.said : null
  return planned(scene.notes, scene.seconds)
}

// S45: a new recording → every animation moves with the sentence it belongs to. `starts` are the
// sentences' starts in the new recording (script.ts alignText), `seconds` the new length.
// The scene remembers the starts, so recording again moves the animations from there.
export function lockToSpeech(
  scene: Scene,
  starts: number[],
  seconds: number,
  basis = basisOf(scene),
): Partial<Scene> {
  if (!starts.length) return { said: undefined }
  if (!basis || basis.length !== starts.length) return { said: starts }
  return { ...retime(scene, basis, starts, seconds), said: starts }
}

// The scene as the synthetic sound makes it: its length, its captions from the exact sentence
// spans, and its animations and traffic moved with their sentences.
export function voiced(scene: Scene, lengths: number[], voice?: Blob): Partial<Scene> {
  const text = scene.notes
  const { spans, seconds } = timeline(lengths)
  const starts = spans.map((s) => s.from)
  const basis = basisOf(scene)
  const cues: Cue[] = cuesFromText(text, seconds, spans)
  return {
    seconds,
    cues,
    ...(basis && basis.length === starts.length ? retime(scene, basis, starts, seconds) : {}),
    said: starts,
    ...(voice ? { voice, trim: 0, gain: 1 } : {}),
  }
}

// ---------- WAV: read, trim silence, join ----------
export type Pcm = { rate: number; samples: Float32Array }

// 16-bit PCM or 32-bit float WAV, any channel count, mixed down to mono.
export function readWav(bytes: Uint8Array): Pcm {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw Error('WAV değil')
  let at = 12
  let format = 0,
    channels = 1,
    rate = 0,
    bits = 16
  while (at + 8 <= bytes.length) {
    const id = tag(at)
    const size = v.getUint32(at + 4, true)
    const body = at + 8
    if (id === 'fmt ') {
      format = v.getUint16(body, true)
      channels = v.getUint16(body + 2, true)
      rate = v.getUint32(body + 4, true)
      bits = v.getUint16(body + 14, true)
      if (format === 0xfffe) format = v.getUint16(body + 24, true)
    } else if (id === 'data') {
      const end = Math.min(bytes.length, body + size)
      const step = (bits / 8) * channels
      const n = Math.floor((end - body) / step)
      const out = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        let sum = 0
        for (let c = 0; c < channels; c++) {
          const p = body + i * step + (c * bits) / 8
          sum +=
            format === 3 && bits === 32
              ? v.getFloat32(p, true)
              : bits === 16
                ? v.getInt16(p, true) / 32768
                : bits === 24
                  ? (v.getUint8(p) | (v.getUint8(p + 1) << 8) | (v.getInt8(p + 2) << 16)) / 8388608
                  : (v.getUint8(p) - 128) / 128
        }
        out[i] = sum / channels
      }
      if (!rate) throw Error('WAV biçimi okunamadı')
      return { rate, samples: out }
    }
    at = body + size + (size % 2)
  }
  throw Error('WAV içinde ses yok')
}

// Silence before and after the speech is cut, so the sentence's span is its speech.
export function trimSilence(p: Pcm, floor = 0.01): Pcm {
  const win = Math.max(1, Math.round(p.rate * 0.01))
  const loud = (i: number) => {
    let peak = 0
    for (let k = i; k < Math.min(p.samples.length, i + win); k++)
      peak = Math.max(peak, Math.abs(p.samples[k]))
    return peak > floor
  }
  let a = 0
  while (a < p.samples.length && !loud(a)) a += win
  let b = p.samples.length
  while (b > a && !loud(Math.max(a, b - win))) b -= win
  // A little air on both sides keeps the first and last sounds whole.
  const pad = Math.round(p.rate * 0.03)
  return {
    rate: p.rate,
    samples: p.samples.slice(Math.max(0, a - pad), Math.min(p.samples.length, b + pad)),
  }
}

function resample(p: Pcm, rate: number): Float32Array {
  if (p.rate === rate) return p.samples
  const n = Math.round((p.samples.length * rate) / p.rate)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = (i * p.rate) / rate
    const k = Math.floor(x)
    const f = x - k
    out[i] = (p.samples[k] ?? 0) * (1 - f) + (p.samples[k + 1] ?? p.samples[k] ?? 0) * f
  }
  return out
}

// Sentences → one mono 16-bit WAV with the timeline's lead, gaps and tail; and their lengths.
export function joinWav(parts: Pcm[]): { wav: Uint8Array; lengths: number[] } {
  const rate = parts[0]?.rate ?? 24000
  const clips = parts.map((p) => resample(p, rate))
  const lengths = clips.map((c) => c.length / rate)
  const { spans, seconds } = timeline(lengths)
  const total = Math.round(seconds * rate)
  const pcm = new Int16Array(total)
  clips.forEach((c, i) => {
    const at = Math.round(spans[i].from * rate)
    for (let k = 0; k < c.length && at + k < total; k++)
      pcm[at + k] = Math.max(-32768, Math.min(32767, Math.round(c[k] * 32767)))
  })
  const wav = new Uint8Array(44 + pcm.byteLength)
  const v = new DataView(wav.buffer)
  const put = (at: number, s: string) => [...s].forEach((ch, i) => (wav[at + i] = ch.charCodeAt(0)))
  put(0, 'RIFF')
  v.setUint32(4, 36 + pcm.byteLength, true)
  put(8, 'WAVE')
  put(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  put(36, 'data')
  v.setUint32(40, pcm.byteLength, true)
  wav.set(new Uint8Array(pcm.buffer), 44)
  return { wav, lengths }
}
