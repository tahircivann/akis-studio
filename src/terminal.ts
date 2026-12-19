import type { Term } from './marks.ts'

// The terminal panel of a scene (S36): where it sits and how its lines wrap. Shared by the
// renderer and the readability audit, so both count rows the same way.
export type TermBox = {
  x: number
  y: number
  w: number
  h: number
  font: number
  row: number
  pad: number
  head: number
}
// The same slot as the code panel. In 9:16 the font is large enough for a 360 px phone.
export const termBox = (vertical: boolean): TermBox =>
  vertical
    ? { x: 40, y: 330, w: 820, h: 440, font: 28, row: 40, pad: 24, head: 46 }
    : { x: 36, y: 150, w: 740, h: 560, font: 25, row: 36, pad: 24, head: 46 }
// Mono glyphs are 0.6 em wide.
export const termCols = (vertical: boolean) => {
  const b = termBox(vertical)
  return Math.floor((b.w - b.pad * 2) / (b.font * 0.6))
}
export const termRowsFit = (vertical: boolean) => {
  const b = termBox(vertical)
  return Math.floor((b.h - b.head - 14) / b.row)
}

export type Tone = 'prompt' | 'cmd' | 'out' | 'ask' | 'reply' | 'ok' | 'fail'
export type Span = { text: string; tone: Tone }
export type Row = { spans: Span[]; alpha: number; cursor: boolean }
export const prompt = '$ '
export const exitText = (code: number) => (code === 0 ? '✓ çıkış kodu 0' : '✕ çıkış kodu ' + code)

// One terminal line as coloured pieces, typed as far as it has been.
function pieces(t: Term): Span[] {
  if (t.line === 'cmd')
    return [
      { text: prompt, tone: 'prompt' },
      { text: t.text.slice(0, t.shown), tone: 'cmd' },
    ]
  if (t.line === 'ask')
    return [
      { text: t.text + ' ', tone: 'ask' },
      { text: t.reply.slice(0, t.replyShown), tone: 'reply' },
    ]
  if (t.line === 'exit') return [{ text: exitText(t.value), tone: t.value === 0 ? 'ok' : 'fail' }]
  return [{ text: t.text, tone: 'out' }]
}
// Break pieces into rows of at most cols characters; later rows are indented by two.
export function wrapSpans(spans: Span[], cols: number): Span[][] {
  const chars = spans.flatMap((s) => [...s.text].map((ch) => ({ ch, tone: s.tone })))
  const rows: Span[][] = []
  let i = 0
  do {
    const room = rows.length ? cols - 2 : cols
    const part = chars.slice(i, i + room)
    i += room
    const row: Span[] = rows.length ? [{ text: '  ', tone: 'out' }] : []
    for (const c of part) {
      const lastSpan = row.at(-1)
      if (lastSpan && lastSpan.tone === c.tone) lastSpan.text += c.ch
      else row.push({ text: c.ch, tone: c.tone })
    }
    rows.push(row)
  } while (i < chars.length)
  return rows
}
// How many rows a full line takes, for the audit.
export const wrappedRows = (t: Pick<Term, 'line' | 'text' | 'reply' | 'value'>, vertical: boolean) =>
  wrapSpans(
    pieces({ ...t, shown: t.text.length, replyShown: t.reply.length, alpha: 1 }),
    termCols(vertical),
  ).length

// The rows on screen: the newest ones that fit, with the cursor where typing goes on.
export function termRows(term: Term[], cursor: 'end' | 'prompt' | null, vertical: boolean): Row[] {
  const cols = termCols(vertical)
  const rows: Row[] = []
  term.forEach((t, i) => {
    const wrapped = wrapSpans(pieces(t), cols)
    wrapped.forEach((spans, k) =>
      rows.push({
        spans,
        alpha: t.alpha,
        cursor: cursor === 'end' && i === term.length - 1 && k === wrapped.length - 1,
      }),
    )
  })
  if (cursor === 'prompt')
    rows.push({ spans: [{ text: prompt, tone: 'prompt' }], alpha: 1, cursor: true })
  return rows.slice(-termRowsFit(vertical))
}
// Whether anything is still being typed, so the cursor stays solid instead of blinking.
export const typingNow = (term: Term[]) => {
  const t = term.at(-1)
  return !!t && (t.shown < t.text.length || (t.line === 'ask' && t.replyShown < t.reply.length))
}
