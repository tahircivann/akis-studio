import { useEffect, useRef, useState } from 'react'
import { Trash2, Crosshair, Snowflake, Plus, Footprints } from 'lucide-react'
import { type Scene, tick, precise, uid } from './model'
import {
  type Mark,
  type MarkType,
  type EventStateName,
  markTypes,
  legacyTypes,
  eventTypes,
  eventStates,
  legacyAs,
  isEvent,
  markSchema,
  nextEvent,
  eventIssues,
  walkthrough,
  sortMarks,
  noteTones,
  termLines,
  textLimits,
  type NoteTone,
  type TermLine,
} from './marks'
import { diagramFor, rowNames, type RowState } from './diagram'
import { sceneMarks } from './render'
import { decode } from './media'
import { Dialog, Select } from './ui'

// Marks belong to the scene, so moving one never touches the audio or captions.
export function MarkPanel({
  scene,
  offset,
  apply,
  seek,
  close,
}: {
  scene: Scene
  offset: number
  apply: (marks: Mark[], group?: string) => void
  seek: (t: number) => void
  close: () => void
}) {
  const marks = sortMarks(scene.marks ?? [])
  const preset = !scene.marks?.length && sceneMarks(scene)
  const d = diagramFor(scene)
  const names = Object.fromEntries(d.nodes.map((n) => [n.id, n.label]))
  const lists = Object.fromEntries(d.nodes.filter((n) => n.list).map((n) => [n.id, n.list!.rows]))
  const routes: Record<string, string> = {}
  for (const e of d.edges) {
    routes[e.from + '>' + e.to] = names[e.from] + ' → ' + names[e.to]
    routes[e.to + '>' + e.from] = names[e.to] + ' → ' + names[e.from]
  }
  const issues = eventIssues(marks, d)
  // A change that would leave an event incomplete is not stored.
  const set = (id: string, v: Partial<Mark>, group = '') => {
    const next = marks.map((m) => (m.id === id ? { ...m, ...v } : m))
    if (next.every((m) => markSchema.safeParse(m).success)) apply(next, group)
  }
  const retype = (m: Mark, type: MarkType) =>
    apply(marks.map((k) => (k.id === m.id ? nextEvent(type, marks, d, m.t, m.id) : k)))
  const add = (type: MarkType, t = offset) =>
    apply([
      ...marks,
      nextEvent(type, marks, d, Math.min(tick(t), tick(scene.seconds - 0.1)), uid().slice(0, 8)),
    ])
  return (
    <Dialog title={'İşaretler · ' + scene.title} close={close} wide>
      <p>
        Kayıt veya oynatma sırasında tuşlarla işaret bırak. İstek senaryosu: 1 İstek, 2 Zaman aşımı, 3
        Tekrar, 4 Başarılı yanıt, 5 Dondur. Genel olaylar: 6 Odak (sıradaki düğüm), 7 Veri akışı
        (sıradaki bağlantı), 8 Durum, 9 Not, 0 Sayaç, K Kamera (önce yaklaş, sonra geniş plan), T
        Terminal (komut, sonra çıktı). İşaretleri şeritte sürükleyerek taşı. Ses ve altyazı yerinde
        kalır.
      </p>
      <Strip
        scene={scene}
        marks={marks}
        offset={offset}
        move={(id, t) => set(id, { t }, 'mark' + id)}
      />
      {preset && (
        <div className="row">
          <small>Bu sahne örnek senaryoyu kullanıyor: 0, 1, 3 ve 7. saniyede dört deneme.</small>
          <span className="grow" />
          <button onClick={() => apply(preset.map((m) => ({ ...m, id: uid().slice(0, 8) })))}>
            Örnek işaretleri düzenlenebilir yap
          </button>
        </div>
      )}
      {!marks.length && d.nodes.length > 1 && (
        <div className="row">
          <small>
            Diyagramdan adım adım bir anlatım üret: her bağlantıda veri akışı, odak ve sayaç.
          </small>
          <span className="grow" />
          <button onClick={() => apply(walkthrough(d, scene.seconds, () => uid().slice(0, 8)))}>
            <Footprints />
            Örnek · adım adım
          </button>
        </div>
      )}
      {issues.length > 0 && (
        <p role="alert" className="warn">
          {issues.slice(0, 3).join(' · ')}
        </p>
      )}
      <div className="markList">
        {marks.map((m) => (
          <div key={m.id} className="row">
            <Select
              label="İşaret türü"
              value={m.type}
              options={markTypes}
              onChange={(type) => retype(m, type as MarkType)}
            />
            <Fields m={m} names={names} routes={routes} lists={lists} set={(v, g) => set(m.id, v, g)} />
            <input
              aria-label="İşaret zamanı (sn)"
              type="number"
              step="0.1"
              min={0}
              max={scene.seconds}
              value={m.t}
              onChange={(e) =>
                set(
                  m.id,
                  { t: Math.max(0, Math.min(tick(scene.seconds - 0.1), tick(+e.target.value))) },
                  'mark' + m.id,
                )
              }
            />
            <button className="icon" title="Bu adıma git" onClick={() => seek(m.t)}>
              <Crosshair />
            </button>
            <button className="icon" title="Bu durumu dondur" onClick={() => add('hold', m.t + 0.96)}>
              <Snowflake />
            </button>
            <button
              className="icon"
              title="İşareti sil"
              onClick={() => apply(marks.filter((k) => k.id !== m.id))}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        {!marks.length && !preset && <p>Bu sahnede işaret yok.</p>}
      </div>
      <footer className="markAdd">
        {[legacyTypes, eventTypes].map((group, i) => (
          <div key={i} className="row">
            <small>{i ? 'Genel olaylar' : 'İstek senaryosu'}</small>
            {(Object.keys(group) as MarkType[]).map((type) => (
              <button
                key={type}
                onClick={() => add(type)}
                title={
                  isEvent(type) ? '' : 'Genel karşılığı: ' + legacyAs[type as keyof typeof legacyAs]
                }
              >
                <Plus />
                {markTypes[type]} · {precise(offset)}
              </button>
            ))}
          </div>
        ))}
      </footer>
    </Dialog>
  )
}
function Strip({
  scene,
  marks,
  offset,
  move,
}: {
  scene: Scene
  marks: Mark[]
  offset: number
  move: (id: string, t: number) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [dragging, drag] = useState('')
  useEffect(() => {
    if (!scene.voice || !canvas.current) return
    let live = true
    decode(scene.voice).then((audio) => {
      if (!live || !canvas.current) return
      const c = canvas.current.getContext('2d')!,
        samples = audio.getChannelData(0),
        rate = audio.sampleRate
      c.clearRect(0, 0, 1000, 80)
      c.fillStyle = '#61e8ba55'
      for (let i = 0; i < 250; i++) {
        const from = Math.floor(((scene.trim || 0) + (i / 250) * scene.seconds) * rate),
          to = Math.floor(((scene.trim || 0) + ((i + 1) / 250) * scene.seconds) * rate)
        let peak = 0
        for (let j = from; j < to; j += 8) peak = Math.max(peak, Math.abs(samples[j] || 0))
        const h = Math.max(2, Math.min(76, peak * 90))
        c.fillRect(i * 4, 40 - h / 2, 2.7, h)
      }
    })
    return () => {
      live = false
    }
  }, [scene.voice, scene.trim, scene.seconds])
  const time = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return tick(
      Math.max(0, Math.min(scene.seconds - 0.1, ((e.clientX - r.left) / r.width) * scene.seconds)),
    )
  }
  return (
    <div
      className="markStrip"
      onPointerMove={(e) => dragging && move(dragging, time(e))}
      onPointerUp={() => drag('')}
      onPointerLeave={() => drag('')}
    >
      <canvas ref={canvas} width="1000" height="80" />
      <i className="cursor" style={{ left: (100 * offset) / scene.seconds + '%' }} />
      {marks.map((m) => (
        <button
          key={m.id}
          className={'mark ' + m.type + (isEvent(m.type) ? ' event' : '')}
          title={markTypes[m.type] + ' · ' + precise(m.t) + (m.text ? ' · ' + m.text : '')}
          style={{ left: (100 * m.t) / scene.seconds + '%' }}
          onPointerDown={(e) => {
            e.currentTarget.parentElement!.setPointerCapture(e.pointerId)
            drag(m.id)
          }}
        >
          {glyph[m.type] ?? markTypes[m.type][0]}
        </button>
      ))}
    </div>
  )
}
const glyph: Partial<Record<MarkType, string>> = {
  step: '☰',
  focus: '◎',
  send: '→',
  state: '●',
  note: '✎',
  count: '#',
  camera: '⌖',
  term: '❯',
}
// The fields an event needs: its node, its edge, its state, its text and its value.
function Fields({
  m,
  names,
  routes,
  lists,
  set,
}: {
  m: Mark
  names: Record<string, string>
  routes: Record<string, string>
  lists: Record<string, string[]>
  set: (v: Partial<Mark>, group?: string) => void
}) {
  if (!isEvent(m.type)) return <span className="markFields" />
  return (
    <span className="markFields">
      {(m.type === 'focus' || m.type === 'state') && (
        <Select
          label="Düğüm"
          value={m.node ?? ''}
          options={m.type === 'focus' ? { '': 'Odağı kaldır', ...names } : names}
          onChange={(node) => set({ node: node || undefined })}
        />
      )}
      {m.type === 'note' && (
        <>
          <Select
            label="Yer"
            value={m.node ?? m.from + '>' + m.to}
            options={{ ...names, ...routes }}
            onChange={(v) => {
              const [from, to] = v.split('>')
              set(to ? { node: undefined, from, to } : { node: v, from: undefined, to: undefined })
            }}
          />
          <Select
            label="Not türü"
            value={m.tone ?? 'warn'}
            options={noteTones}
            onChange={(tone) => set({ tone: tone as NoteTone })}
          />
        </>
      )}
      {m.type === 'term' && (
        <>
          <Select
            label="Satır"
            value={m.line ?? 'cmd'}
            options={termLines}
            onChange={(line) =>
              set(
                line === 'exit'
                  ? { line: 'exit', value: m.value ?? 0, text: undefined, reply: undefined }
                  : {
                      line: line as TermLine,
                      text: m.text || 'komut',
                      reply: line === 'ask' ? (m.reply ?? '') : undefined,
                    },
              )
            }
          />
          {m.line !== 'exit' && (
            <input
              className="markText"
              aria-label={termLines[m.line ?? 'cmd']}
              maxLength={textLimits.term}
              spellCheck={false}
              value={m.text ?? ''}
              onChange={(e) => set({ text: e.target.value }, 'text' + m.id)}
            />
          )}
          {m.line === 'ask' && (
            <input
              aria-label="Cevap"
              placeholder="Cevap"
              maxLength={textLimits.reply}
              value={m.reply ?? ''}
              onChange={(e) => set({ reply: e.target.value }, 'reply' + m.id)}
            />
          )}
          {m.line === 'exit' && (
            <input
              aria-label="Çıkış kodu"
              type="number"
              step="1"
              min="0"
              max="255"
              value={m.value ?? 0}
              onChange={(e) =>
                set(
                  { value: Math.max(0, Math.min(255, Math.round(+e.target.value || 0))) },
                  'value' + m.id,
                )
              }
            />
          )}
        </>
      )}
      {m.type === 'camera' && (
        <>
          <Select
            label="Çekim"
            value={m.node ?? ''}
            options={{ '': 'Geniş plan', ...names }}
            onChange={(node) =>
              set(node ? { node, zoom: m.zoom ?? 1.6 } : { node: undefined, zoom: undefined })
            }
          />
          {m.node && (
            <input
              aria-label="Yakınlık"
              title="Yakınlık · 1 ile 2,5 arası"
              type="number"
              min="1"
              max="2.5"
              step="0.1"
              value={m.zoom ?? 1.6}
              onChange={(e) =>
                set(
                  { zoom: Math.max(1, Math.min(2.5, Math.round(+e.target.value * 10) / 10 || 1.6)) },
                  'zoom' + m.id,
                )
              }
            />
          )}
        </>
      )}
      {m.type === 'step' && (
        <>
          <Select
            label="Liste"
            value={m.node ?? ''}
            options={Object.fromEntries(Object.keys(lists).map((id) => [id, names[id]]))}
            onChange={(node) => set({ node, row: 1 })}
          />
          <Select
            label="Satır"
            value={String(m.row ?? 1)}
            options={Object.fromEntries(
              (lists[m.node ?? ''] ?? []).map((r, i) => [String(i + 1), i + 1 + '. ' + r]),
            )}
            onChange={(row) => set({ row: +row })}
          />
          <Select
            label="Satır durumu"
            value={m.state ?? 'run'}
            options={rowNames}
            onChange={(state) => set({ state: state as RowState })}
          />
        </>
      )}
      {m.type === 'send' && (
        <Select
          label="Bağlantı"
          value={m.from + '>' + m.to}
          options={routes}
          onChange={(v) => {
            const [from, to] = v.split('>')
            set({ from, to })
          }}
        />
      )}
      {m.type === 'state' && (
        <Select
          label="Durum"
          value={m.state ?? 'ok'}
          options={eventStates}
          onChange={(state) => set({ state: state as EventStateName })}
        />
      )}
      {(m.type === 'note' || m.type === 'send' || m.type === 'count') && (
        <input
          className="markText"
          aria-label={m.type === 'count' ? 'Sayaç adı' : m.type === 'note' ? 'Not' : 'Akış etiketi'}
          placeholder={m.type === 'send' ? 'Etiket (isteğe bağlı)' : ''}
          maxLength={m.type === 'note' ? textLimits.note : textLimits.other}
          value={m.text ?? ''}
          onChange={(e) => set({ text: e.target.value }, 'text' + m.id)}
        />
      )}
      {m.type === 'count' && (
        <input
          aria-label="Sayaç değeri"
          type="number"
          step="1"
          value={m.value ?? 0}
          onChange={(e) => set({ value: Math.round(+e.target.value || 0) }, 'value' + m.id)}
        />
      )}
    </span>
  )
}
