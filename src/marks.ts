import { z } from 'zod'

// Narrator cues for the diagram, in seconds from the start of the scene.
export const markTypes = {
  request: 'İstek',
  timeout: 'Zaman aşımı',
  retry: 'Tekrar',
  success: 'Başarılı yanıt',
  hold: 'Dondur',
} as const
export type MarkType = keyof typeof markTypes
export const markKeys: Record<string, MarkType> = {
  '1': 'request',
  '2': 'timeout',
  '3': 'retry',
  '4': 'success',
  '5': 'hold',
}
export const markSchema = z.object({
  id: z.string().min(1).max(40),
  t: z.number().min(0).max(600),
  type: z.enum(Object.keys(markTypes) as [MarkType, ...MarkType[]]),
})
export type Mark = z.infer<typeof markSchema>
export const travel = 0.95
const round = (n: number) => Math.round(n * 1000) / 1000
export const sortMarks = (marks: Mark[]) =>
  marks.slice().sort((a, b) => a.t - b.t || a.id.localeCompare(b.id))

// Same rules as captions: keep marks that stay inside the clipped range, shifted to its start.
export function clipMarks(marks: Mark[] | undefined, shift: number, length: number) {
  return marks?.map((m) => ({ ...m, t: round(m.t - shift) })).filter((m) => m.t >= 0 && m.t < length)
}
export function shiftMarks(marks: Mark[] | undefined, from: number, delta: number) {
  return marks?.map((m) => (m.t >= from ? { ...m, t: round(Math.max(0, m.t + delta)) } : m))
}

// The example scenario: attempts at 0, 1, 3 and 7 seconds, the fourth one succeeds.
export function backoffMarks(): Mark[] {
  return [
    ['request', 0],
    ['timeout', 0.95],
    ['retry', 1],
    ['timeout', 1.95],
    ['retry', 3],
    ['timeout', 3.95],
    ['retry', 7],
    ['success', 7.95],
  ].map(([type, t], i) => ({ id: 'm' + i, type: type as MarkType, t: t as number }))
}

export type Tone = 'idle' | 'busy' | 'fail' | 'ok'
export type DiagramState = {
  // Request position along the whole path, 0..1. Null while nothing travels.
  pulse: number | null
  returning: boolean
  label: string
  tone: Tone
  attempt: number
  frozen: boolean
}
const idle: DiagramState = {
  pulse: null,
  returning: false,
  label: '',
  tone: 'idle',
  attempt: 0,
  frozen: false,
}

// A pure function of the marks and the time, so preview, export and both aspect ratios agree.
export function diagramState(input: Mark[] | undefined, time: number): DiagramState {
  const marks = sortMarks(input ?? [])
  const hold = marks.find((m) => m.type === 'hold' && m.t <= time)
  if (hold) {
    const next = marks.find((m) => m.t > hold.t && m.type !== 'hold')
    if (!next || time < next.t)
      return {
        ...diagramState(
          marks.filter((m) => m !== hold),
          hold.t,
        ),
        frozen: true,
      }
  }
  let state = idle,
    attempt = 0
  for (const [i, m] of marks.entries()) {
    if (m.t > time) break
    if (m.type === 'hold') continue
    const since = time - m.t,
      next = marks.slice(i + 1).find((n) => n.type !== 'hold')
    if (m.type === 'request' || m.type === 'retry') {
      attempt = m.type === 'request' ? 1 : attempt + 1
      const moving = since < travel
      state = {
        pulse: moving ? since / travel : null,
        returning: false,
        attempt,
        tone: 'busy',
        frozen: false,
        label: attempt + '. deneme   ·   ' + (moving ? 'İstek gidiyor' : 'Yanıt bekleniyor'),
      }
    } else if (m.type === 'timeout') {
      const wait = next && (next.type === 'retry' || next.type === 'request') ? next.t - time : null
      state = {
        pulse: null,
        returning: false,
        attempt,
        tone: 'fail',
        frozen: false,
        label:
          (attempt || 1) +
          '. deneme   ·   Zaman aşımı' +
          (wait !== null
            ? '   ·   ' + Math.max(0, Math.ceil(wait * 10) / 10).toFixed(1) + ' sn bekle'
            : ''),
      }
    } else {
      const moving = since < travel
      state = {
        pulse: moving ? 1 - since / travel : null,
        returning: moving,
        attempt,
        tone: 'ok',
        frozen: false,
        label: (attempt || 1) + '. deneme   ·   200 OK',
      }
    }
  }
  return state
}
// Index of the first frame at 30 fps that shows a mark.
export const firstFrame = (t: number, fps = 30) => Math.ceil(round(t * fps) - 1e-6)
