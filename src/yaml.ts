import { z } from 'zod'
import { Document, LineCounter, parseDocument, isMap, isSeq, type Node as YNode } from 'yaml'
import { type Project } from './model.ts'
import { projectSchema, assemble } from './projectschema.ts'
import { type Mark, eventIssues } from './marks.ts'
import { diagramFor, diagramSchema } from './diagram.ts'
import { codeSchema } from './code.ts'
import { planSchema } from './plan.ts'

// A whole project as one readable YAML file. Recordings are named, not embedded:
// `voice: ses-01.webm` points at a file next to project.yaml in a backup.
// Events have short forms for writing by hand, and ids are made up on import.

const audioExt: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
}
export const mimeOf = (name: string) => {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return Object.entries(audioExt).find(([, e]) => e === ext)?.[0] ?? 'audio/webm'
}
const two = (i: number) => String(i + 1).padStart(2, '0')
export const voiceName = (i: number, type: string) =>
  'ses-' + two(i) + '.' + (audioExt[type.split(';')[0]] ?? 'webm')
export const demoName = (i: number) => 'demo-' + two(i) + '.webm'

// Narrator marks in their shortest form.
function shortMark(m: Mark): Record<string, unknown> {
  const t = m.t
  switch (m.type) {
    case 'focus':
      return { t, focus: m.node ?? null }
    case 'send':
      return { t, send: m.from + ' -> ' + m.to, ...(m.text ? { text: m.text } : {}) }
    case 'state':
      return { t, state: m.node, is: m.state }
    case 'note':
      return {
        t,
        note: m.node ?? m.from + ' -> ' + m.to,
        text: m.text ?? '',
        ...(m.tone ? { tone: m.tone } : {}),
      }
    case 'term': {
      const typed = m.typed === false ? { typed: false } : {}
      if (m.line === 'exit') return { t, exit: m.value ?? 0 }
      if (m.line === 'ask') return { t, ask: m.text, reply: m.reply ?? '', ...typed }
      return { t, [m.line ?? 'out']: m.text, ...typed }
    }
    case 'count':
      return { t, count: m.text, value: m.value }
    case 'step':
      return { t, step: m.node, row: m.row, is: m.state }
    case 'camera':
      return { t, camera: m.node ?? null, ...(m.zoom !== undefined ? { zoom: m.zoom } : {}) }
    default:
      return { t, type: m.type }
  }
}
const clean = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T

export type Media = Map<string, Blob>
// Project → YAML text and the recordings it names.
export function toYaml(p: Project): { text: string; media: Media } {
  const media: Media = new Map()
  const scenes = p.scenes.map((s, i) => {
    let voice: string | undefined, demo: Record<string, unknown> | undefined
    if (s.voice) {
      voice = voiceName(i, s.voice.type)
      media.set(voice, s.voice)
    }
    if (s.demo) {
      const name = demoName(i)
      media.set(name, s.demo.video)
      demo = { ...s.demo, video: name }
    }
    return clean({
      title: s.title,
      kind: s.kind,
      seconds: s.seconds,
      notes: s.notes || undefined,
      theme: s.theme,
      sim: s.sim,
      part: s.part,
      voice,
      trim: s.trim,
      gain: s.gain,
      demo,
      cues: s.cues?.length ? s.cues : undefined,
      said: s.said?.length ? s.said : undefined,
      // Through the schemas, so keys come out in one order and a round trip is stable.
      code: s.code && codeSchema.parse(s.code),
      diagram: s.diagram && diagramSchema.parse(s.diagram),
      events: s.marks?.length
        ? s.marks
            .slice()
            .sort((a, b) => a.t - b.t)
            .map(shortMark)
        : undefined,
    })
  })
  const data = clean({
    name: p.name,
    theme: p.theme,
    sfx: p.sfx ? (p.sfx === 1 ? true : p.sfx) : undefined,
    hook: p.hook || undefined,
    scenes,
    cards: p.cards.map((c) =>
      clean({
        q: c.q,
        a: c.a,
        level: c.level || undefined,
        due: c.due || undefined,
        misses: c.misses || undefined,
      }),
    ),
    plan: p.plan && planSchema.parse(p.plan),
  })
  const doc = new Document(data)
  // Short rows stay on one line: events, cues, nodes, edges, groups, positions.
  const flow = (path: (string | number)[]) => {
    const n = doc.getIn(path, true)
    if (!isSeq(n)) return
    for (const item of n.items)
      if (isMap(item)) {
        // A node with a list stays multi-line; its rows go on one line each.
        if (item.has('list')) {
          const rows = item.getIn(['list', 'rows'], true)
          if (isSeq(rows)) rows.flow = false
          const tx = item.getIn(['list', 'tx'], true)
          if (isMap(tx)) tx.flow = true
        } else item.flow = true
      }
  }
  scenes.forEach((s, i) => {
    for (const key of ['events', 'cues']) flow(['scenes', i, key])
    const said = doc.getIn(['scenes', i, 'said'], true)
    if (isSeq(said)) said.flow = true
    for (const key of ['nodes', 'edges', 'groups', 'portrait', 'traffic'])
      flow(['scenes', i, 'diagram', key])
  })
  const head =
    '# Akış Studio projesi. Ses ve demo dosyaları adla gösterilir.\n' +
    '# Olaylar: focus, send: a -> b, state + is, note + text, count + value, step + row + is, camera (+ zoom),\n' +
    '# note: a -> b (bağlantıya), tone: info | warn | danger; terminal: cmd, out, ask + reply, exit.\n' +
    '# notes (ya da say): sahnenin konuşma metni; altyazı ve süre önerisi buradan gelir.\n' +
    '# sfx: true (ya da 0–1 arası düzey) olaylara ses efekti ekler.\n' +
    '# hook: true en çarpıcı anı videonun başına koyar; hook: 3 yalnızca 3. sahneye bakar.\n'
  return { text: head + doc.toString({ lineWidth: 0 }), media }
}

export type YamlIssue = { line: number; text: string }
export type YamlResult =
  { ok: true; project: Project; missing: string[] } | { ok: false; issues: YamlIssue[] }

const arrow = /^\s*([^\s>→-][^>→]*?)\s*(?:->|→)\s*(\S.*?)\s*$/
type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v)

// Short event forms → marks. The index of every event is kept, so errors point at its line.
// Made-up ids follow the file order, so events at the same moment keep the order they were written in.
function longMark(e: unknown, j: number, bad: (text: string) => void): unknown {
  if (!isObj(e)) return e
  const base = { id: typeof e.id === 'string' ? e.id : 'y' + String(j).padStart(3, '0'), t: e.t }
  if ('type' in e) return { ...e, ...base }
  if ('focus' in e) return clean({ ...base, type: 'focus', node: e.focus || undefined })
  if ('send' in e) {
    const m = typeof e.send === 'string' && e.send.match(arrow)
    if (!m) bad('Veri akışı "kaynak -> hedef" biçiminde olmalı')
    return clean({ ...base, type: 'send', from: m ? m[1] : '', to: m ? m[2] : '', text: e.text })
  }
  if ('state' in e) return clean({ ...base, type: 'state', node: e.state, state: e.is ?? 'ok' })
  if ('note' in e) {
    // A note on an edge is written "a -> b".
    const edge = typeof e.note === 'string' && e.note.match(arrow)
    return clean({
      ...base,
      type: 'note',
      node: edge ? undefined : e.note,
      from: edge ? edge[1] : undefined,
      to: edge ? edge[2] : undefined,
      text: e.text ?? '',
      tone: e.tone,
    })
  }
  for (const line of ['cmd', 'out', 'ask', 'exit'] as const)
    if (line in e)
      return clean({
        ...base,
        type: 'term',
        line,
        text: line === 'exit' ? undefined : typeof e[line] === 'number' ? String(e[line]) : e[line],
        value: line === 'exit' ? e.exit : undefined,
        reply: line === 'ask' ? (e.reply ?? '') : undefined,
        typed: e.typed,
      })
  if ('count' in e) return clean({ ...base, type: 'count', text: e.count, value: e.value })
  if ('step' in e)
    return clean({ ...base, type: 'step', node: e.step, row: e.row, state: e.is ?? 'done' })
  // camera: a node to frame, or nothing for the whole diagram.
  if ('camera' in e)
    return clean({ ...base, type: 'camera', node: e.camera || undefined, zoom: e.zoom })
  bad(
    'Olay türü anlaşılamadı: focus, send, state, note, count, step, camera, cmd, out, ask, exit ya da type yaz',
  )
  return { ...e, ...base }
}
// Diagram shortcuts: "a -> b" edges and default part, colour and size for nodes.
function longDiagram(d: unknown, bad: (path: (string | number)[], text: string) => void): unknown {
  if (!isObj(d)) return d
  const nodes = Array.isArray(d.nodes)
    ? d.nodes.map((n) => (isObj(n) ? { item: 'rack', hue: 'blue', scale: 0.6, ...n } : n))
    : d.nodes
  const edges = Array.isArray(d.edges)
    ? d.edges.map((e, i) => {
        if (typeof e !== 'string') return e
        const m = e.match(arrow)
        if (!m) bad(['edges', i], 'Bağlantı "kaynak -> hedef" biçiminde olmalı')
        return m ? { from: m[1], to: m[2] } : e
      })
    : d.edges
  return { v: 1, ...d, nodes, edges }
}

// YAML text → project. Every problem is reported with its line; nothing is half applied.
// media: recordings by name. Without strict, a missing recording only drops it.
export function fromYaml(
  text: string,
  media: Media = new Map(),
  { strict = false, keep }: { strict?: boolean; keep?: Pick<Project, 'id'> } = {},
): YamlResult {
  const lines = new LineCounter()
  const doc = parseDocument(text, { lineCounter: lines, prettyErrors: false, uniqueKeys: true })
  const lineAt = (offset: number) => lines.linePos(offset).line
  const issues: YamlIssue[] = doc.errors.map((e) => ({
    line: lineAt(e.pos[0]),
    text: 'YAML okunamadı · ' + e.message.split('\n')[0],
  }))
  if (issues.length) return { ok: false, issues }
  // Find the line of a path, or of its nearest parent that exists.
  const where = (path: PropertyKey[]): number => {
    for (let k = path.length; k >= 0; k--) {
      const n = doc.getIn(path.slice(0, k) as (string | number)[], true) as YNode | undefined
      if (n && 'range' in n && n.range) return lineAt(n.range[0])
    }
    return 1
  }
  const root: unknown = doc.toJS()
  if (!isObj(root) || !Array.isArray(root.scenes))
    return { ok: false, issues: [{ line: 1, text: 'Dosyada "name" ve "scenes" olmalı' }] }
  // A row reported here is not reported again by the schema.
  const reported = new Set<string>()
  const add = (path: (string | number)[], text: string) => {
    reported.add(path.slice(0, 4).join('.'))
    issues.push({ line: where(path), text: label(path) + text })
  }
  const missing: string[] = []
  const files: (Blob | undefined)[][] = []
  const scenes = root.scenes.map((s, i) => {
    if (!isObj(s)) return s
    const at = ['scenes', i]
    const events = Array.isArray(s.events)
      ? s.events.map((e, j) => longMark(e, j, (text) => add([...at, 'events', j], text)))
      : undefined
    const out: Raw = { notes: '', ...s, marks: events ?? s.marks }
    delete out.events
    // `say` is the narration under its spoken name; it is the same field as notes.
    if ('say' in s) {
      if ('notes' in s) add([...at, 'say'], 'say ve notes aynı alan; yalnız birini yaz')
      out.notes = s.say ?? ''
      delete out.say
    }
    if (s.diagram !== undefined)
      out.diagram = longDiagram(s.diagram, (p, text) => add([...at, 'diagram', ...p], text))
    const take = (name: unknown, key: string) => {
      if (typeof name !== 'string') return undefined
      const blob = media.get(name)
      if (!blob) {
        if (strict) add([...at, key], 'Dosya bulunamadı: ' + name)
        else missing.push(name)
      }
      return blob
    }
    const voice = take(s.voice, 'voice')
    const demo = isObj(s.demo) ? take(s.demo.video, 'demo') : undefined
    files[i] = [voice, demo]
    if (s.voice !== undefined) out.voice = voice ? voice.type || mimeOf(String(s.voice)) : undefined
    if (isObj(s.demo)) {
      if (demo) out.demo = { ...s.demo, video: undefined }
      else delete out.demo
    }
    // Times past the end of the scene would be dropped silently by the editor.
    const seconds = typeof s.seconds === 'number' ? s.seconds : Infinity
    ;(Array.isArray(out.marks) ? out.marks : []).forEach((m, j) => {
      if (isObj(m) && typeof m.t === 'number' && m.t >= seconds)
        add([...at, 'events', j, 't'], 'Olay sahne bittikten sonra: ' + m.t + ' ≥ ' + seconds + ' sn')
    })
    ;(Array.isArray(s.cues) ? s.cues : []).forEach((c, j, all) => {
      if (!isObj(c)) return
      const prev = all[j - 1]
      if (typeof c.to === 'number' && c.to > seconds)
        add([...at, 'cues', j], 'Altyazı sahne bittikten sonra bitiyor')
      if (isObj(prev) && typeof c.from === 'number' && typeof prev.to === 'number' && c.from < prev.to)
        add([...at, 'cues', j], 'Altyazı bir öncekiyle çakışıyor')
    })
    return out
  })
  const cards = Array.isArray(root.cards)
    ? root.cards.map((c) => (isObj(c) ? { level: 0, due: 0, ...c } : c))
    : []
  const data = { ...root, scenes, cards }
  const parsed = projectSchema.safeParse(data, { error: z.locales.tr().localeError })
  if (!parsed.success)
    for (const issue of parsed.error.issues.slice(0, 8)) {
      const path = issue.path.map((k) => (k === 'marks' ? 'events' : k)) as (string | number)[]
      if (reported.has(path.slice(0, 4).join('.'))) continue
      issues.push({ line: where(path), text: label(path) + issue.message })
    }
  if (parsed.success)
    // Events must point at nodes and edges the scene's diagram has.
    parsed.data.scenes.forEach((s, i) => {
      const d = diagramFor({ kind: s.kind, diagram: s.diagram })
      s.marks?.forEach((m, j) => {
        const [problem] = eventIssues([m], d)
        if (problem) add(['scenes', i, 'events', j], problem)
      })
    })
  if (issues.length || !parsed.success)
    return { ok: false, issues: issues.sort((a, b) => a.line - b.line) }
  try {
    const project = assemble(parsed.data, (i, kind) => files[i]?.[kind === 'audio' ? 0 : 1])
    if (keep) project.id = keep.id
    return { ok: true, project, missing: [...new Set(missing)] }
  } catch (e) {
    return { ok: false, issues: [{ line: 1, text: (e as Error).message }] }
  }
}
const names: Record<string, string> = {
  scenes: 'Sahne',
  events: 'olay',
  cues: 'altyazı',
  cards: 'Kart',
  nodes: 'düğüm',
  edges: 'bağlantı',
  groups: 'alan',
}
// "Sahne 2 · diagram · bağlantı 1 · " for scenes.1.diagram.edges.0
function label(path: (string | number)[]): string {
  const out: string[] = []
  path.forEach((k, i) => {
    if (typeof k === 'number') return
    const next = path[i + 1]
    out.push((names[k] ?? k) + (typeof next === 'number' ? ' ' + (next + 1) : ''))
  })
  return out.length ? out.join(' · ') + ' · ' : ''
}

// Which scene the cursor is in, for the live preview.
export function sceneAt(text: string, offset: number): number {
  const doc = parseDocument(text)
  const scenes = doc.getIn(['scenes'], true)
  if (!isSeq(scenes)) return 0
  const i = scenes.items.findIndex((n) => {
    const range = (n as YNode | null)?.range
    return !!range && offset < range[2]
  })
  return i < 0 ? Math.max(0, scenes.items.length - 1) : i
}
