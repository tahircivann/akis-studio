import { type Scene } from './model.ts'
import { captionRows, lines, sceneMarks } from './render.ts'
import { theme, lowContrast } from './theme.ts'
import { diagramFor, labelOverlaps, groupIssues, labelBoxes, listIssues, listBoxes } from './diagram.ts'
import { eventIssues, sceneHasTerminal } from './marks.ts'
import { termRowsFit, wrappedRows } from './terminal.ts'

// A note holds two rows; Inter averages about half an em per character. The phone is narrower.
export const noteChars = Math.floor(520 / (28 * 0.52)) * 2 - 2
export type Finding = { index: number; aspect: '16:9' | '9:16' | 'Stil'; text: string }
// Checks that do not need a canvas, so they run on every edit and in tests.
export function audit(scenes: Scene[]): Finding[] {
  const out: Finding[] = []
  const seen = new Set<string>()
  scenes.forEach((s, index) => {
    const t = theme(s.look)
    const low = lowContrast(t)
    if (low.length && !seen.has(s.look ?? '')) {
      seen.add(s.look ?? '')
      for (const l of low)
        out.push({
          index,
          aspect: 'Stil',
          text: l.name + ' kontrastı ' + l.ratio.toFixed(1) + ':1, hedef 4,5:1',
        })
    }
    const status =
      !!sceneMarks(s) ||
      ['limit', 'throttled', 'retry', 'breaker', 'open'].includes(s.kind) ||
      !!s.diagram?.traffic?.length
    // Node labels must not run into each other in either format, 360 px phones included.
    const d = diagramFor(s)
    for (const [aspect, pairs] of [
      ['16:9', labelOverlaps(d, false)],
      ['9:16', labelOverlaps(d, true, status)],
    ] as const)
      if (pairs.length)
        out.push({
          index,
          aspect,
          text:
            'Düğüm etiketleri çakışıyor · ' +
            pairs
              .slice(0, 2)
              .map((p) => p.join(' / '))
              .join(', ') +
            (pairs.length > 2 ? ' ve ' + (pairs.length - 2) + ' çift daha' : ''),
        })
    const code = !!s.code?.text.trim()
    const terminal = sceneHasTerminal(s.marks)
    if (code && terminal)
      out.push({
        index,
        aspect: 'Stil',
        text: 'Kod paneli ve terminal aynı sahnede · terminal gösterilmez',
      })
    // A command that breaks over many rows pushes the rest of the terminal out of view.
    if (terminal && !code)
      for (const m of s.marks ?? []) {
        if (m.type !== 'term') continue
        const rows = wrappedRows(
          { line: m.line!, text: m.text ?? '', reply: m.reply ?? '', value: m.value ?? 0 },
          true,
        )
        if (rows > 3)
          out.push({
            index,
            aspect: '9:16',
            text:
              'Terminal satırı ' +
              rows +
              ' satıra bölünüyor (ekranda ' +
              termRowsFit(true) +
              ' satır var) · "' +
              (m.text ?? '').slice(0, 24) +
              '…"',
          })
      }
    for (const m of s.marks ?? []) {
      if (m.type !== 'note' || !m.text) continue
      for (const vertical of [false, true]) {
        const per = Math.floor(520 / ((vertical ? 28 : 24) * 0.52))
        if (m.text.length + 2 > per * 2)
          out.push({
            index,
            aspect: vertical ? '9:16' : '16:9',
            text: 'Not iki satıra sığmıyor · "' + m.text.slice(0, 24) + '…"',
          })
      }
    }
    // A subtitle must not cover a node label. The code panel moves the diagram, so skip it.
    if (s.cues?.length && !code && !terminal)
      for (const vertical of [false, true]) {
        const top = Math.min(...s.cues.map((c) => captionRows(c.text, vertical, t.captionScale).top))
        const under = [
          ...labelBoxes(d, vertical, status).slice(0, d.nodes.length),
          ...listBoxes(d, vertical, status),
        ].filter((b) => b.y + b.h > top + 6)
        if (under.length)
          out.push({
            index,
            aspect: vertical ? '9:16' : '16:9',
            text:
              'Altyazı düğüm etiketini ya da listeyi kapatıyor · ' +
              under
                .slice(0, 3)
                .map((b) => b.label)
                .join(', '),
          })
      }
    // Events that point at a missing node or edge would silently show nothing.
    for (const text of eventIssues(s.marks, d)) out.push({ index, aspect: 'Stil', text })
    for (const vertical of [false, true])
      for (const text of listIssues(d, vertical, status))
        out.push({ index, aspect: vertical ? '9:16' : '16:9', text })
    for (const vertical of [false, true])
      for (const text of groupIssues(d, vertical, status))
        out.push({ index, aspect: vertical ? '9:16' : '16:9', text })
    // 16:9: the title is drawn on one line and would be squeezed to fit.
    const room = Math.floor((s.kind === 'text' ? 56 : 44) / t.titleScale)
    if (s.kind !== 'text' && s.title.length > room)
      out.push({
        index,
        aspect: '16:9',
        text: 'Başlık sıkışıyor · ' + s.title.length + '/' + room + ' karakter',
      })
    if (s.kind === 'text' && s.title.length > room * 2)
      out.push({ index, aspect: '16:9', text: 'Kapak yazısı iki satıra sığmıyor' })
    if (lines(s.title, 27).length > 3)
      out.push({ index, aspect: '9:16', text: 'Başlık dört satıra taşıyor ve küçülüyor' })
    for (const cue of s.cues ?? []) {
      const h = captionRows(cue.text, false, t.captionScale)
      const v = captionRows(cue.text, true, t.captionScale)
      if (h.rows.length > 2)
        out.push({
          index,
          aspect: '16:9',
          text: 'Altyazı ' + h.rows.length + ' satır · "' + cue.text.slice(0, 32) + '…"',
        })
      else if (status && h.top < 739 + 30)
        out.push({ index, aspect: '16:9', text: 'Altyazı durum etiketiyle çakışıyor' })
      if (v.rows.length > 3)
        out.push({
          index,
          aspect: '9:16',
          text: 'Altyazı ' + v.rows.length + ' satır · "' + cue.text.slice(0, 32) + '…"',
        })
      // Code and terminal scenes stack the diagram low in 9:16; long captions would cover it.
      else if ((code || terminal) && v.top < 1360)
        out.push({ index, aspect: '9:16', text: 'Altyazı diyagramın üstüne biniyor' })
    }
  })
  return out
}
