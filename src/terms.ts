import type { Cue } from './model.ts'

// A local glossary the user approves. It only changes caption text, never the audio.
export type Term = { from: string; to: string }
export const suggestedTerms: Term[] = [
  { from: 'redis', to: 'Redis' },
  { from: 'ttl', to: 'TTL' },
  { from: 'http 429', to: 'HTTP 429' },
  { from: 'api', to: 'API' },
  { from: 'sql', to: 'SQL' },
  { from: 'json', to: 'JSON' },
  { from: 'post', to: 'POST' },
  { from: 'idempotensi', to: 'idempotency' },
  { from: 'retry after', to: 'Retry-After' },
]
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Whole words only, so a Turkish suffix such as Redis'e or API'ye keeps its ending.
export function applyTerms(text: string, terms: Term[]) {
  let out = text
  for (const t of terms) {
    const words = t.from.trim().split(/\s+/).map(escape).join('[\\s-]+')
    if (!words) continue
    out = out.replace(new RegExp('(?<![\\p{L}\\p{N}])' + words + '(?![\\p{L}\\p{N}])', 'giu'), t.to)
  }
  return out
}
export function termChanges(cues: Cue[], terms: Term[]) {
  return cues
    .map((c, index) => ({ index, before: c.text, after: applyTerms(c.text, terms) }))
    .filter((d) => d.after !== d.before)
}

// Replace only the cues inside a re-transcribed range. Cues outside it stay as the user left them.
export function mergeRange(cues: Cue[], from: number, to: number, fresh: Cue[]) {
  const kept = cues.filter((c) => c.to <= from || c.from >= to)
  const added = fresh
    .map((c) => ({ ...c, from: Math.max(from, c.from), to: Math.min(to, c.to) }))
    .filter((c) => c.to > c.from && c.text.trim())
  return [...kept, ...added].sort((a, b) => a.from - b.from)
}

export type CueIssue = 'empty' | 'zero' | 'outside' | 'overlap' | ''
export const issueText: Record<Exclude<CueIssue, ''>, string> = {
  empty: '1–150 karakter gir.',
  zero: 'Süresi sıfır. Bitişi başlangıçtan sonraya al.',
  outside: 'Sahne sınırı dışına taşıyor.',
  overlap: 'Önceki satırla kesişiyor.',
}
export function cueIssues(cues: Cue[], seconds: number): CueIssue[] {
  return cues.map((c, i) =>
    !c.text.trim() || c.text.length > 150
      ? 'empty'
      : c.from >= c.to
        ? 'zero'
        : c.from < 0 || c.to > seconds
          ? 'outside'
          : i > 0 && c.from < cues[i - 1].to
            ? 'overlap'
            : '',
  )
}
// The sentences around a point: the previous and the next cue, for a short listening loop.
export function context(cues: Cue[], from: number, to: number, seconds: number) {
  const before = cues.filter((c) => c.to <= from + 0.01).at(-1)
  const after = cues.find((c) => c.from >= to - 0.01)
  return { from: Math.max(0, before?.from ?? from - 2), to: Math.min(seconds, after?.to ?? to + 2) }
}
