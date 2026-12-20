// The narration a scene is read with (its notes, `say` in YAML) is the source of its captions.
// Text → sentences → caption pieces that fit two rows on a phone → times. With a recording the
// times follow the speech found in the audio (energy only, on the device); without one they
// follow the reading speed. Everything here is a pure function, so the studio, the command line
// and the tests give the same captions.
import { type Cue } from './model.ts'
import { type Mark } from './marks.ts'
import { defaultWpm, words } from './plan.ts'
import { lines } from './render.ts'

// A phone caption row holds 33 characters (render.ts captionRows); two rows keep the diagram clear.
export const captionRow = 33
export const captionRowsMax = 2
const fits = (s: string) => lines(s, captionRow).length <= captionRowsMax

// Short words that end with a dot but do not end a sentence.
const abbreviations = /(?:^|\s)(?:vb|vs|örn|bkz|yak|sn|dk|no|nr|dr|prof|doç|mr|ms|vd|e\.g|i\.e|etc)\.$/i
export function sentences(text: string): string[] {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (!flat) return []
  const out: string[] = []
  let start = 0
  for (const m of flat.matchAll(/[.!?…]+["'”’)]*(?=\s+\S)/g)) {
    const end = m.index! + m[0].length
    const piece = flat.slice(start, end)
    // "3.5", "v2.1" and abbreviations stay inside the sentence.
    if (abbreviations.test(piece) || (/\d$/.test(piece.slice(0, -1)) && /^\s*\d/.test(flat.slice(end))))
      continue
    out.push(piece.trim())
    start = end
  }
  out.push(flat.slice(start).trim())
  return out.filter(Boolean)
}

// One sentence → the fewest pieces that each fit two phone rows, close in length, broken
// after punctuation or before a conjunction where possible (a small search over break points).
const joins = /^(?:ve|ama|fakat|ancak|çünkü|sonra|yani|veya|ya|ki|but|and|then|so)$/i
export function pieces(sentence: string): string[] {
  if (fits(sentence)) return [sentence]
  const w = sentence.split(' ')
  const text = (i: number, j: number) => w.slice(i, j).join(' ')
  for (let n = 2; n <= w.length; n++) {
    const target = sentence.length / n
    // best[k][j]: lowest cost of the first j words in k pieces.
    const best = Array.from({ length: n + 1 }, () => new Array<number>(w.length + 1).fill(Infinity))
    const from = Array.from({ length: n + 1 }, () => new Array<number>(w.length + 1).fill(0))
    best[0][0] = 0
    for (let k = 1; k <= n; k++)
      for (let j = 1; j <= w.length; j++)
        for (let i = k - 1; i < j; i++) {
          if (best[k - 1][i] === Infinity) continue
          const piece = text(i, j)
          if (!fits(piece)) continue
          let cost = (piece.length - target) ** 2
          if (j < w.length) {
            if (/[,;:]$/.test(w[j - 1])) cost -= target * target * 0.2
            else if (joins.test(w[j])) cost -= target * target * 0.1
          }
          if (best[k - 1][i] + cost < best[k][j]) {
            best[k][j] = best[k - 1][i] + cost
            from[k][j] = i
          }
        }
    if (best[n][w.length] === Infinity) continue
    const out: string[] = []
    for (let k = n, j = w.length; k > 0; k--) {
      const i = from[k][j]
      out.unshift(text(i, j))
      j = i
    }
    return out
  }
  return [sentence]
}
export function captionPieces(text: string) {
  return sentences(text).flatMap((s, i) =>
    pieces(s).map((p, k, all) => ({ text: p, sentence: i, last: k === all.length - 1 })),
  )
}

// Seconds the text takes to read aloud, and the scene length to suggest for it.
export const readSeconds = (text: string, wpm = defaultWpm) => (words(text) / wpm) * 60
export const suggestSeconds = (text: string, wpm = defaultWpm) =>
  Math.min(600, Math.max(3, Math.ceil(readSeconds(text, wpm) + 1)))

// Marks keep their place in the story when a scene gets longer or shorter.
export function scaleMarks(marks: Mark[] | undefined, from: number, to: number) {
  if (!marks?.length || from <= 0 || from === to) return marks
  const k = to / from
  return marks.map((m) => ({ ...m, t: Math.min(to - 0.1, Math.round(m.t * k * 10) / 10) }))
}

export type Span = { from: number; to: number }
// Active 0.1 s ticks (coverage.ts activeTicks) → stretches of speech. Pauses shorter than
// `bridge` are breaths inside a phrase; stretches shorter than `least` are clicks.
export function speechSpans(ticks: number[], bridge = 0.4, least = 0.25): Span[] {
  const spans: Span[] = []
  for (const k of ticks) {
    const t = k / 10
    const last = spans.at(-1)
    if (last && t - last.to <= bridge) last.to = t + 0.1
    else spans.push({ from: t, to: t + 0.1 })
  }
  return spans
    .filter((s) => s.to - s.from >= least)
    .map((s) => ({ from: round(s.from), to: round(s.to) }))
}
const round = (n: number) => Math.round(n * 100) / 100

// Text and scene length (and the speech in its recording, if any) → captions.
// Sentences are placed first: their ends are matched to pauses in the recording, all at once,
// so a long pause wins over a near guess. Pieces of a sentence then share its speech by length.
export const cuesFromText = (text: string, seconds: number, speech?: Span[]): Cue[] =>
  alignText(text, seconds, speech).cues
// The same alignment, with where each sentence starts (S45: animations follow these).
export function alignText(
  text: string,
  seconds: number,
  speech?: Span[],
): { cues: Cue[]; starts: number[] } {
  const list = captionPieces(text)
  if (!list.length || seconds < 0.5) return { cues: [], starts: [] }
  const spans =
    speech
      ?.filter((s) => s.from < seconds)
      .map((s) => ({ ...s, to: Math.min(s.to, seconds) }))
      .filter((s) => s.to > s.from) ?? []
  const timeline = spans.length ? spans : [{ from: 0.2, to: Math.max(0.6, seconds - 0.3) }]
  const talk = timeline.reduce((n, s) => n + s.to - s.from, 0)
  // Speech time ↔ clock time.
  const at = (spoken: number) => {
    let left = spoken
    for (const s of timeline) {
      const len = s.to - s.from
      if (left <= len + 1e-9) return s.from + left
      left -= len
    }
    return timeline.at(-1)!.to
  }
  const spokenAt = (t: number) =>
    timeline.reduce((n, s) => n + Math.max(0, Math.min(t, s.to) - s.from), 0)
  // A sentence end weighs a little more: speakers slow down there.
  const weight = list.map((p) => p.text.length + (p.last ? 6 : 2))
  const count = list.at(-1)!.sentence + 1
  const per = Array.from({ length: count }, (_, i) =>
    weight.filter((_, k) => list[k].sentence === i).reduce((a, b) => a + b, 0),
  )
  const total = per.reduce((a, b) => a + b, 0)
  let sum = 0
  const ends = [0, ...per.map((w) => (sum += w) / total)].map((share) => at(share * talk))
  ends[0] = timeline[0].from
  // Match sentence ends to pauses (the starts of later spans) in order. Leaving an end
  // unmatched costs a little; leaving a long pause unused costs more.
  const gaps = spans.slice(1).map((s, j) => ({ t: s.from, len: s.from - spans[j].to }))
  if (count > 1 && gaps.length) {
    const S = count - 1
    const G = gaps.length
    const skipEnd = 2
    const skipGap = (j: number) => 1.5 * Math.min(1, gaps[j].len)
    // cost[i][j]: best cost of the first i sentence ends using the first j pauses.
    const cost = Array.from({ length: S + 1 }, () => new Array<number>(G + 1).fill(Infinity))
    const step = Array.from({ length: S + 1 }, () => new Array<number>(G + 1).fill(0))
    cost[0][0] = 0
    for (let i = 0; i <= S; i++)
      for (let j = 0; j <= G; j++) {
        const c = cost[i][j]
        if (c === Infinity) continue
        const move = (a: number, b: number, v: number, kind: number) => {
          if (a <= S && b <= G && c + v < cost[a][b]) {
            cost[a][b] = c + v
            step[a][b] = kind
          }
        }
        if (i < S) move(i + 1, j, skipEnd, 1)
        if (j < G) move(i, j + 1, skipGap(j), 2)
        if (i < S && j < G) move(i + 1, j + 1, Math.abs(ends[i + 1] - gaps[j].t), 3)
      }
    for (let i = S, j = G; i > 0 || j > 0;) {
      const kind = step[i][j]
      if (kind === 3) ends[i] = gaps[j - 1].t
      if (kind !== 2) i--
      if (kind !== 1) j--
    }
  }
  ends[count] = timeline.at(-1)!.to
  // Pieces share their sentence's speech by length.
  const bounds: number[] = []
  for (let i = 0; i < count; i++) {
    const idx = list.flatMap((p, k) => (p.sentence === i ? [k] : []))
    const a = spokenAt(ends[i])
    const b = Math.max(a, spokenAt(ends[i + 1]))
    const w = idx.reduce((n, k) => n + weight[k], 0)
    let run = 0
    for (const k of idx) {
      bounds[k] = k === idx[0] ? ends[i] : at(a + ((b - a) * run) / w)
      run += weight[k]
    }
  }
  bounds.push(ends[count])
  const cues: Cue[] = list.map((p, i) => ({
    from: round(Math.max(0, bounds[i])),
    // A caption ends where its speech ends, not after the pause that follows.
    to: round(
      Math.min(seconds, p.last && spans.length ? lastSpeech(spans, bounds[i + 1]) : bounds[i + 1]),
    ),
    text: p.text.slice(0, 150),
  }))
  // A caption stays up across a short pause instead of blinking off, and lasts long enough to read.
  for (let i = 0; i < cues.length; i++) {
    const next = cues[i + 1]
    if (next && next.from - cues[i].to < 0.8) cues[i].to = next.from
    if (cues[i].to - cues[i].from < 0.6)
      cues[i].to = round(Math.min(next?.from ?? seconds, cues[i].from + 0.6))
  }
  return {
    cues: cues.filter((c) => c.to > c.from),
    starts: ends.slice(0, count).map((t) => round(Math.max(0, t))),
  }
}
// The end of the last speech before time t.
const lastSpeech = (spans: Span[], t: number) =>
  spans.filter((s) => s.from < t - 1e-9).reduce((end, s) => Math.max(end, Math.min(s.to, t)), 0) || t

// Where the reader is in the text after `elapsed` seconds at the given pace: the prompter
// highlights this sentence while recording. The reader can also move it by hand.
export function sentenceAt(list: string[], elapsed: number, wpm = defaultWpm) {
  let t = 0
  for (const [i, s] of list.entries()) {
    t += (words(s) / wpm) * 60 + 0.3
    if (elapsed < t) return i
  }
  return Math.max(0, list.length - 1)
}
