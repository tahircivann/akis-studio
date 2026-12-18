import { useEffect, useRef, useState } from 'react'
import { Trash2, Crosshair, Snowflake, Plus } from 'lucide-react'
import { type Scene, tick, precise, uid } from './model'
import { type Mark, type MarkType, markTypes, sortMarks } from './marks'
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
  const set = (id: string, v: Partial<Mark>, group = '') =>
    apply(
      marks.map((m) => (m.id === id ? { ...m, ...v } : m)),
      group,
    )
  const add = (type: MarkType, t = offset) =>
    apply([...marks, { id: uid().slice(0, 8), type, t: Math.min(tick(t), tick(scene.seconds - 0.1)) }])
  return (
    <Dialog title={'İşaretler · ' + scene.title} close={close} wide>
      <p>
        Kayıt veya oynatma sırasında 1 İstek, 2 Zaman aşımı, 3 Tekrar, 4 Başarılı yanıt, 5 Dondur
        tuşlarıyla işaret bırak. İşaretleri şeritte sürükleyerek taşı. Ses ve altyazı yerinde kalır.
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
      <div className="markList">
        {marks.map((m) => (
          <div key={m.id} className="row">
            <Select
              label="İşaret türü"
              value={m.type}
              options={markTypes}
              onChange={(type) => set(m.id, { type: type as MarkType })}
            />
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
      <footer>
        {(Object.keys(markTypes) as MarkType[]).map((type) => (
          <button key={type} onClick={() => add(type)}>
            <Plus />
            {markTypes[type]} · {precise(offset)}
          </button>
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
          className={'mark ' + m.type}
          title={markTypes[m.type] + ' · ' + precise(m.t)}
          style={{ left: (100 * m.t) / scene.seconds + '%' }}
          onPointerDown={(e) => {
            e.currentTarget.parentElement!.setPointerCapture(e.pointerId)
            drag(m.id)
          }}
        >
          {markTypes[m.type][0]}
        </button>
      ))}
    </div>
  )
}
