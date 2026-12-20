// Sound effects for events: a whoosh when data moves, a thud when a part fails, a chime when it
// recovers, ticks for counters and keys for typed commands. Every sound is made here from numbers,
// so there are no sound files, no licences, and the same project always gives the same audio.
// While the narrator speaks, a sound is held at least 12 dB under the voice.
import { type Mark, sortMarks, typing } from './marks.ts'
import { diagramFor, type Diagram } from './diagram.ts'
import type { Kind } from './model.ts'
import { trafficEvents, unit } from './traffic.ts'

export const sfxKinds = ['whoosh', 'camera', 'fail', 'slow', 'ok', 'tick', 'pop', 'key', 'tap'] as const
export type SfxKind = (typeof sfxKinds)[number]
export type SfxCue = { t: number; kind: SfxKind; v?: number }

// Seconds each sound lasts, and how loud it is next to the others.
export const sfxLength: Record<SfxKind, number> = {
  whoosh: 0.3,
  camera: 0.45,
  fail: 0.4,
  slow: 0.35,
  ok: 0.5,
  tick: 0.04,
  pop: 0.12,
  key: 0.015,
  tap: 0.15,
}
const loud: Record<SfxKind, number> = {
  whoosh: 0.5,
  camera: 0.3,
  fail: 0.9,
  slow: 0.6,
  ok: 0.6,
  tick: 0.45,
  pop: 0.45,
  key: 0.18,
  tap: 0.3,
}
// Peak of the loudest sound at level 1, about -9 dBFS.
export const sfxPeak = 0.35
// Under speech a sound's peak is at most this share of the voice's peak: about -13 dB, so lossy
// audio coding still leaves it 12 dB under.
export const duckRatio = 0.22
// A voice this loud (about -34 dBFS) counts as speech.
const speech = 0.02
// Sounds of one kind closer than this are one sound; failures in a crowd thin out further.
const merge = 0.08
const crowdGap = 0.15

type SceneLike = { kind: Kind; diagram?: Diagram; marks?: Mark[]; seconds: number }

// The sounds of a scene, in time order.
export function sfxCues(scene: SceneLike): SfxCue[] {
  const out: SfxCue[] = []
  const add = (t: number, kind: SfxKind, v?: number) => out.push({ t, kind, ...(v ? { v } : {}) })
  const keys = (t: number, text: string) => {
    const n = Math.min(text.length, Math.ceil(typing.rate * typing.longest))
    const step = Math.min(1 / typing.rate, typing.longest / Math.max(1, text.length))
    for (let i = 0; i < n; i++) add(t + i * step, 'key', i % 4)
  }
  for (const m of sortMarks(scene.marks ?? [])) {
    switch (m.type) {
      case 'request':
      case 'retry':
      case 'send':
        add(m.t, 'whoosh')
        break
      case 'timeout':
        add(m.t, 'fail')
        break
      case 'success':
        add(m.t, 'ok')
        break
      case 'state':
        if (m.state === 'fail' || m.state === 'slow' || m.state === 'ok') add(m.t, m.state)
        break
      case 'step':
        if (m.state === 'done') add(m.t, 'tick')
        else if (m.state === 'fail') add(m.t, 'fail')
        else if (m.state === 'undo') add(m.t, 'slow')
        break
      case 'count':
        add(m.t, 'tick')
        break
      case 'note':
        add(m.t, 'pop')
        break
      case 'camera':
        add(m.t, 'camera')
        break
      case 'term':
        if (m.line === 'exit') add(m.t, m.value ? 'fail' : 'ok')
        else if (m.typed !== false && m.line === 'cmd' && m.text) keys(m.t, m.text)
        else if (m.typed !== false && m.line === 'ask' && m.reply) keys(m.t + typing.think, m.reply)
        break
    }
  }
  // Failed requests in a crowd: a soft tap where each one stops, at most one per crowdGap.
  const flows = diagramFor(scene).traffic
  if (flows?.length) {
    let last = -Infinity
    for (const t of trafficEvents(flows)
      .filter((s) => !s.ok)
      .map((s) => s.t1)
      .sort((a, b) => a - b))
      if (t - last >= crowdGap) {
        add(t, 'tap')
        last = t
      }
  }
  out.sort((a, b) => a.t - b.t || sfxKinds.indexOf(a.kind) - sfxKinds.indexOf(b.kind))
  const seen = new Map<SfxKind, number>()
  return out.filter((c) => {
    if (c.t < 0 || c.t >= scene.seconds) return false
    const prev = seen.get(c.kind)
    if (c.kind !== 'key' && prev !== undefined && c.t - prev < merge) return false
    seen.set(c.kind, c.t)
    return true
  })
}

// One sound at a sample rate, with a peak of 1.
const sounds = new Map<string, Float32Array>()
export function sfxSound(kind: SfxKind, rate: number, v = 0): Float32Array {
  const key = kind + rate + ':' + v
  const hit = sounds.get(key)
  if (hit) return hit
  const n = Math.round(sfxLength[kind] * rate)
  const pcm = new Float32Array(n)
  const noise = (i: number) => unit(i, v, sfxKinds.indexOf(kind)) * 2 - 1
  let phase = 0,
    phase2 = 0,
    lp = 0,
    lp2 = 0
  for (let i = 0; i < n; i++) {
    const t = i / rate,
      x = i / n
    let s = 0
    switch (kind) {
      case 'whoosh':
      case 'camera': {
        // Noise through a sweeping low-pass, swelling in and out.
        const cut =
          kind === 'whoosh' ? 0.04 + 0.22 * Math.sin(Math.PI * x) : 0.02 + 0.1 * Math.sin(Math.PI * x)
        lp += cut * (noise(i) - lp)
        lp2 += cut * (lp - lp2)
        s = lp2 * Math.sin(Math.PI * x) ** 2
        break
      }
      case 'fail': {
        // A falling low tone with a short click on top.
        phase += (2 * Math.PI * (55 + 85 * Math.exp(-t * 14))) / rate
        s = Math.sin(phase) * Math.exp(-t * 9) + (t < 0.006 ? noise(i) * 0.5 * (1 - t / 0.006) : 0)
        break
      }
      case 'slow':
        phase += (2 * Math.PI * (330 - 83 * x)) / rate
        s = Math.sin(phase) * Math.exp(-t * 7) * Math.min(1, t / 0.01)
        break
      case 'ok':
        // Two notes, the second a fifth above.
        s =
          Math.sin(2 * Math.PI * 660 * t) * Math.exp(-t * 8) * Math.min(1, t / 0.005) +
          (t > 0.08
            ? Math.sin(2 * Math.PI * 990 * (t - 0.08)) *
              Math.exp(-(t - 0.08) * 7) *
              Math.min(1, (t - 0.08) / 0.005)
            : 0)
        break
      case 'tick':
        s = Math.sin(2 * Math.PI * 1800 * t) * Math.exp(-t * 160)
        break
      case 'pop':
        phase2 += (2 * Math.PI * (880 - 280 * x)) / rate
        s = Math.sin(phase2) * Math.exp(-t * 35) * Math.min(1, t / 0.002)
        break
      case 'key': {
        lp += 0.5 * (noise(i) - lp)
        s = (noise(i) - lp) * Math.exp(-t * (300 + 40 * v))
        break
      }
      case 'tap':
        phase += (2 * Math.PI * (90 + 60 * Math.exp(-t * 30))) / rate
        s = Math.sin(phase) * Math.exp(-t * 25) * Math.min(1, t / 0.002)
        break
    }
    pcm[i] = s
  }
  // Fade the last 5 ms so no sound ends in a click.
  const tail = Math.min(n, Math.round(rate * 0.005))
  for (let i = 0; i < tail; i++) pcm[n - 1 - i] *= i / tail
  let peak = 0
  for (const s of pcm) peak = Math.max(peak, Math.abs(s))
  if (peak) for (let i = 0; i < n; i++) pcm[i] /= peak
  sounds.set(key, pcm)
  return pcm
}

// The scene's narration, for ducking: samples at `rate`, where scene time 0 is sample `from`.
export type VoiceTrack = { pcm: Float32Array; rate: number; from: number; gain: number }

// How loud a cue plays: its own level, or under speech at most a quarter of the voice's peak.
export function sfxGain(cue: SfxCue, level: number, voice?: VoiceTrack | null) {
  const own = sfxPeak * level * loud[cue.kind]
  if (!voice) return own
  const a = Math.max(0, voice.from + Math.floor((cue.t - 0.05) * voice.rate))
  const b = Math.min(
    voice.pcm.length,
    voice.from + Math.ceil((cue.t + sfxLength[cue.kind] + 0.05) * voice.rate),
  )
  let peak = 0
  for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(voice.pcm[i]))
  peak *= voice.gain
  return peak > speech ? Math.min(own, duckRatio * peak) : own
}

// Add the cues that sound during out to out, which starts at scene time `start`.
export function mixSfx(
  out: Float32Array,
  start: number,
  rate: number,
  cues: SfxCue[],
  level: number,
  voice?: VoiceTrack | null,
) {
  if (!(level > 0)) return out
  const end = start + out.length / rate
  for (const c of cues) {
    if (c.t >= end || c.t + sfxLength[c.kind] <= start) continue
    const s = sfxSound(c.kind, rate, c.v),
      g = sfxGain(c, level, voice),
      at = Math.round((c.t - start) * rate)
    for (let i = Math.max(0, -at); i < s.length && at + i < out.length; i++) out[at + i] += s[i] * g
  }
  return out
}

// YAML: true or a level from 0 to 1. Off unless asked.
export const sfxLevel = (v: unknown) => (v === true ? 1 : typeof v === 'number' ? v : 0)
