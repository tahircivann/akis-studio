import { z } from 'zod'

// Code shown next to the diagram. It is only tokenized for colour, never evaluated.
export const languages = { ts: 'TypeScript', sql: 'SQL', json: 'JSON', text: 'Düz metin' } as const
export type Lang = keyof typeof languages
export const codeLinkSchema = z.object({
  id: z.string().min(1).max(40),
  line: z.number().int().min(0).max(399),
  node: z.number().int().min(0).max(39),
  t: z.number().min(0).max(600),
  // The line text at link time, to notice when the code changes under the link.
  text: z.string().max(400),
})
export const codeSchema = z.object({
  lang: z.enum(Object.keys(languages) as [Lang, ...Lang[]]),
  text: z.string().max(12000),
  links: z.array(codeLinkSchema).max(100),
  zoom: z.boolean(),
  first: z.number().int().min(0).max(399),
  layout: z.enum(['stack', 'sequence']),
})
export type CodeLink = z.infer<typeof codeLinkSchema>
export type Code = z.infer<typeof codeSchema>
export const emptyCode = (): Code => ({
  lang: 'ts',
  text: '',
  links: [],
  zoom: true,
  first: 0,
  layout: 'stack',
})
export const codeLines = (text: string) => text.replace(/\t/g, '  ').split(/\r?\n/).slice(0, 400)

export type Token = {
  text: string
  kind: 'plain' | 'keyword' | 'string' | 'number' | 'comment' | 'key' | 'punct'
}
const keywords: Record<Lang, RegExp> = {
  ts: /^(?:const|let|var|function|return|if|else|await|async|new|throw|try|catch|import|export|from|type|interface|class|extends|true|false|null|undefined|for|of|in|while)$/,
  sql: /^(?:select|insert|into|values|update|set|delete|from|where|and|or|not|null|create|table|unique|index|primary|key|on|conflict|do|nothing|returning|begin|commit|rollback|transaction|join|left|inner|order|by|limit|group|having|as)$/i,
  json: /^(?:true|false|null)$/,
  text: /^$/,
}
const pattern =
  /(\/\/.*$|--.*$|#.*$)|("(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|`(?:\\.|[^`\\])*`?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)|(\s+)|([^\sA-Za-z_$\d"'`]+)/g
// One line at a time keeps highlighting local, fast and safe for any input.
export function tokenize(line: string, lang: Lang): Token[] {
  if (lang === 'text') return [{ text: line, kind: 'plain' }]
  const out: Token[] = []
  for (const m of line.matchAll(pattern)) {
    const [text, comment, str, num, word] = m
    const commentOk =
      comment &&
      ((lang === 'ts' && comment.startsWith('//')) || (lang === 'sql' && comment.startsWith('--')))
    if (commentOk) out.push({ text, kind: 'comment' })
    else if (comment)
      out.push(...tokenize(comment.slice(0, 1), 'text'), ...tokenize(comment.slice(1), lang))
    else if (str) {
      const after = line.slice((m.index ?? 0) + text.length).trimStart()
      out.push({ text, kind: lang === 'json' && after.startsWith(':') ? 'key' : 'string' })
    } else if (num) out.push({ text, kind: 'number' })
    else if (word) out.push({ text, kind: keywords[lang].test(word) ? 'keyword' : 'plain' })
    else out.push({ text, kind: text.trim() ? 'punct' : 'plain' })
  }
  return out
}

// Narrower than the general filter: routes like /api/orders are normal in code, keys are not.
export function secretInCode(text: string) {
  if (
    /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk|pk|rk)_(?:live|test)_[\w]{8,}|\bsk-[\w-]{16,}|\b(?:gh[pousr]_|github_pat_)[\w]{8,}|\bAKIA[0-9A-Z]{16}\b|\beyJ[\w-]{10,}\.[\w-]{10,}|\bxox[abpr]-[\w-]{10,}|Bearer\s+[\w.~+/-]{12,}|(?:password|passwd|secret|token|api[_-]?key|parola|şifre)["']?\s*[:=]\s*["']?(?!\s*(?:process\.env|env\.|\$\{|<|\.\.\.|["']?\s*$))[^\s"',;]{6,}|\b[\w.+-]+@[\w-]+\.[\w.]+\b|\b(?:\d{1,3}\.){3}\d{1,3}\b|(?:postgres|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s/:@]+:[^\s/@]+@/i.test(
      text,
    )
  )
    return 'Kodda erişim bilgisi, e-posta veya IP adresi olabilir. Örnek değerle değiştir.'
  return ''
}

export function invalidLinks(code: Code) {
  const lines = codeLines(code.text)
  return new Set(code.links.filter((l) => lines[l.line] !== l.text).map((l) => l.id))
}
export function activeLink(code: Code | undefined, time: number) {
  if (!code?.links.length) return null
  const bad = invalidLinks(code)
  const valid = code.links.filter((l) => !bad.has(l.id) && l.t <= time).sort((a, b) => a.t - b.t)
  return valid.at(-1) ?? null
}
// Lines that would not fit at a readable size. The UI suggests a split or a focus window instead.
export const limits = { horizontal: 46, vertical: 40, rows: { horizontal: 14, vertical: 12 } }
export function longLines(code: Code, vertical: boolean) {
  const max = vertical ? limits.vertical : limits.horizontal
  return codeLines(code.text)
    .map((l, i) => ({ line: i, length: l.length }))
    .filter((l) => l.length > max)
}
// The visible window of lines: follow the active line when zoom is on, else the chosen frame.
export function windowFor(code: Code, active: number | null, vertical: boolean) {
  const total = codeLines(code.text).length
  const rows = vertical ? limits.rows.vertical : limits.rows.horizontal
  const wanted = code.zoom && active !== null ? active - Math.floor(rows / 3) : code.first
  const first = Math.max(0, Math.min(wanted, total - rows))
  return { first, last: Math.min(total, first + rows) }
}
// Same rule as captions and marks when a scene is split or trimmed.
export function clipCode(code: Code | undefined, shift: number, length: number) {
  if (!code) return code
  return {
    ...code,
    links: code.links
      .map((l) => ({ ...l, t: Math.round((l.t - shift) * 1000) / 1000 }))
      .filter((l) => l.t >= 0 && l.t < length),
  }
}
// Break a long line at the last space or comma that fits, keeping its indentation.
export function splitLine(text: string, line: number, max: number) {
  const lines = codeLines(text)
  const row = lines[line]
  if (!row || row.length <= max) return text
  const indent = row.match(/^\s*/)![0]
  const cut = Math.max(row.lastIndexOf(' ', max), row.lastIndexOf(',', max - 1) + 1)
  if (cut <= indent.length) return text
  lines.splice(line, 1, row.slice(0, cut).trimEnd(), indent + '  ' + row.slice(cut).trimStart())
  return lines.join('\n')
}
// The links keep their place when lines are inserted above them.
export function relink(code: Code, text: string): Code {
  const lines = codeLines(text)
  return {
    ...code,
    text,
    links: code.links.map((l) => {
      if (lines[l.line] === l.text) return l
      const moved = lines.indexOf(l.text)
      return moved >= 0 ? { ...l, line: moved } : l
    }),
  }
}
