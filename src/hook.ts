// S48: a cold open. The episode starts with its most dramatic moment for a few seconds (a part
// failing, the biggest counter, a wave of requests), then goes back to the beginning. The moment
// is found from the events, so nobody has to choose it, and it is checked like any scene.
import { type Scene, clipCues } from './model.ts'
import { diagramFor } from './diagram.ts'
import { trafficEvents } from './traffic.ts'

// How long the opening lasts, and where the moment sits in it.
export const hookSeconds = 3
const before = 1
// The strongest event lands here in the opening, before the question covers the picture.
export const hookPeak = 1.4
export const hookFade = 0.8
// The question shown as the opening ends.
export const hookLine = 'Nasıl buraya geldik?'

type Moment = { index: number; t: number; score: number }
// How much happens in the scene around time t: failures weigh most, then big numbers and crowds.
export function dramaAt(s: Scene, t: number): number {
  const from = t - before,
    to = t - before + hookSeconds
  let score = 0
  for (const m of s.marks ?? []) {
    if (m.t < from || m.t > to) continue
    if (m.type === 'timeout') score += 4
    if (m.type === 'state')
      score += m.state === 'fail' ? 5 : m.state === 'slow' ? 2 : m.state === 'ok' ? 0.5 : 0
    if (m.type === 'step' && m.state === 'fail') score += 4
    if (m.type === 'term' && m.line === 'exit' && m.value) score += 4
    if (m.type === 'note') score += m.tone === 'danger' ? 3 : m.tone === 'warn' ? 2 : 0
    if (m.type === 'count') score += 1.5 * Math.log10(Math.max(1, Math.abs(m.value ?? 0)))
  }
  const flows = diagramFor(s).traffic
  if (flows?.length) {
    const segs = trafficEvents(flows)
    const fails = segs.filter((g) => !g.ok && g.t1 >= from && g.t1 <= to).length
    const moving = segs.filter((g) => g.t0 <= to && g.t1 >= from).length
    score += 2 * Math.log10(1 + fails) + Math.log10(1 + moving)
  }
  return score
}

// The strongest moment: of the whole episode, or of scene `only` (counted from 0).
export function pickHook(scenes: Scene[], only?: number): Moment | null {
  let best: Moment | null = null
  scenes.forEach((s, index) => {
    if ((only !== undefined && index !== only) || s.demo || s.seconds < 2 || s.hook) return
    const times = [
      ...(s.marks ?? []).map((m) => m.t),
      ...(diagramFor(s).traffic ?? []).map((f) => f.start + f.spread / 2 + f.hop),
    ]
    if (only !== undefined && !times.length) times.push(s.seconds / 2)
    for (const t of times) {
      const score = dramaAt(s, t)
      if (score > (best?.score ?? 0) || (only !== undefined && !best))
        best = { index, t: Math.min(t, s.seconds), score }
    }
  })
  return best
}

// The project's choice: true picks the moment, a scene number picks it in that scene.
export type HookChoice = boolean | number | undefined
// The scenes with the opening in front of them. The opening is the chosen scene seen through a
// window: its picture, sound and captions from that time on (render.ts and media.ts read `hook`).
export function withHook(scenes: Scene[], choice: HookChoice): Scene[] {
  if (!choice || !scenes.length) return scenes
  const m = pickHook(scenes, typeof choice === 'number' ? choice - 1 : undefined)
  if (!m) return scenes
  const s = scenes[m.index]
  const seconds = Math.min(hookSeconds, s.seconds)
  // The last strong event around the moment (a failure, a warning, a big number) is shown in
  // full before the question.
  const strong = (s.marks ?? [])
    .filter((e) => e.t >= m.t - before && e.t <= m.t - before + hookSeconds)
    .filter((e) => dramaAt({ ...s, marks: [e], diagram: { ...diagramFor(s), traffic: [] } }, e.t) >= 2)
    .map((e) => e.t)
  const peak = strong.length ? Math.max(...strong) : m.t
  const from = Math.round(Math.max(0, Math.min(s.seconds - seconds, peak - hookPeak)) * 10) / 10
  const opening: Scene = {
    ...s,
    id: s.id + '-hook',
    part: undefined,
    seconds,
    hook: { from, index: m.index, length: s.seconds },
    // Captions that would start under the closing question are left out.
    cues: clipCues(s.cues, from, seconds)?.filter((c) => c.from < seconds - hookFade - 0.2),
    trim: s.voice ? (s.trim || 0) + from : s.trim,
  }
  return [opening, ...scenes]
}
// Scene number shown on screen: the opening shows its source's, the rest keep their own.
export const shownIndex = (scenes: Scene[], index: number) =>
  scenes[index]?.hook ? scenes[index].hook!.index : scenes[0]?.hook ? index - 1 : index
