import { uncoveredSound } from './coverage'
import { useEffect, useRef, useState } from 'react'
import { Captions, Download, Plus, Trash2, TriangleAlert, WandSparkles } from 'lucide-react'
import { type Cue, type Scene, subtitles, risk, riskAcross, tick, timecode } from './model'
import { decode } from './media'
import { Dialog, Select } from './ui'
import { download } from './storage'

type Result = { text: string; chunks?: { text: string; timestamp: [number | null, number | null] }[] }
export function CaptionPanel({
  scene,
  extra,
  start,
  close,
  apply,
  checkExport,
}: {
  scene: Scene
  extra: string
  start: number
  close: () => void
  apply: (c: Cue[]) => void
  checkExport: (c: Cue[]) => string
}) {
  const [cues, set] = useState(scene.cues || [])
  const [active, setActive] = useState<number[]>([])
  const gap = uncoveredSound(active, cues, scene.seconds)
  const [language, choose] = useState('turkish')
  const [busy, working] = useState(''),
    [error, fail] = useState('')
  const worker = useRef<Worker | null>(null)
  useEffect(
    () => () => {
      worker.current?.terminate()
      worker.current = null
    },
    [],
  )
  function cancel() {
    worker.current?.terminate()
    worker.current = null
    working('')
  }
  async function transcribe() {
    fail('')
    working('Yerel model hazırlanıyor…')
    try {
      const w = (worker.current = new Worker(new URL('./transcribe.worker.ts', import.meta.url), {
        type: 'module',
      }))
      w.onerror = () => {
        fail('Model yüklenemedi. Yerel model dosyalarını kontrol et.')
        cancel()
      }
      w.onmessage = ({
        data,
      }: {
        data: { working?: boolean; error?: string; result?: Result; active?: number[] }
      }) => {
        if (data.working) {
          working('Kayıt bu cihazda yazıya dökülüyor…')
          return
        }
        if (data.error) {
          fail('Whisper çalıştırılamadı. ' + data.error)
          cancel()
          return
        }
        const out = data.result
        const chunks = out?.chunks?.length
          ? out.chunks
          : [{ text: out?.text || '', timestamp: [0, scene.seconds] }]
        const list: Cue[] = []
        for (const chunk of chunks) {
          const from = Math.max(list.at(-1)?.to || 0, tick(chunk.timestamp[0] ?? 0))
          const to = Math.min(scene.seconds, tick(chunk.timestamp[1] ?? scene.seconds))
          if (to <= from) continue
          const parts = chunk.text
            .trim()
            .split(/\s+/)
            .reduce<string[]>((l, w) => {
              if (!l.length || l.at(-1)!.length + w.length > 66) l.push(w)
              else l[l.length - 1] += ' ' + w
              return l
            }, [])
            .filter(Boolean)
          for (const [i, text] of parts.entries()) {
            const a = tick(from + (i * (to - from)) / parts.length),
              b = tick(from + ((i + 1) * (to - from)) / parts.length)
            if (b > a) list.push({ from: a, to: b, text })
          }
        }
        if (!list.length) fail('Konuşma algılanmadı. Dili kontrol et veya satır ekle.')
        else {
          set(list)
          setActive(data.active || [])
        }
        cancel()
      }
      const audio = await decode(scene.voice!)
      if (worker.current !== w) return
      const seconds = Math.min(scene.seconds, audio.duration - (scene.trim || 0))
      if (seconds <= 0) throw Error('Seçimde ses yok.')
      const ctx = new OfflineAudioContext(1, Math.ceil(seconds * 16000), 16000)
      const src = ctx.createBufferSource()
      src.buffer = audio
      src.connect(ctx.destination)
      src.start(0, scene.trim || 0, seconds)
      const samples = (await ctx.startRendering()).getChannelData(0).slice()
      if (worker.current === w)
        w.postMessage({ samples, language, base: new URL('./', document.baseURI).href }, [
          samples.buffer,
        ])
    } catch (e) {
      cancel()
      fail(String(e))
    }
  }
  function patch(i: number, change: Partial<Cue>) {
    set(cues.map((c, k) => (k === i ? { ...c, ...change } : c)))
  }
  const errors = cues.map(
    (c, i) =>
      risk(c.text, extra) ||
      (!c.text.trim() || c.text.length > 150
        ? '1–150 karakter gir.'
        : c.from < 0 || c.to > scene.seconds || c.from >= c.to || c.from < (cues[i - 1]?.to || 0)
          ? 'Süreler çakışıyor veya sahne sınırı dışında.'
          : ''),
  )
  const crossRisk = riskAcross(
    cues.map((c) => c.text),
    extra,
  )
  const blocked = checkExport(cues)
  const disabled = !!busy || errors.some(Boolean) || !!crossRisk
  const next = cues.at(-1)?.to ?? 0
  return (
    <Dialog wide title="Sahne altyazıları" close={close}>
      <div className="row">
        <h3>
          <Captions />
          {scene.title}
        </h3>
        <small>{scene.seconds} sn</small>
      </div>
      <div className="pair">
        <Select
          label="Konuşma dili"
          value={language}
          onChange={choose}
          options={{ turkish: 'Türkçe', english: 'English' }}
        />
        {busy ? (
          <button onClick={cancel}>İptal et</button>
        ) : (
          <button className="primary" disabled={!scene.voice} onClick={transcribe}>
            <WandSparkles />
            {cues.length ? 'Yeniden yazıya dök' : 'Yazıya dök'}
          </button>
        )}
      </div>
      <p>
        {busy ||
          (scene.voice
            ? 'Whisper Tiny bu cihazda çalışır. Taslağı kontrol et. Yeniden çalıştırırsan bu listedeki metin değişir.'
            : 'Otomatik altyazı için sahneye ses ekle. Metni elle de girebilirsin.')}{' '}
        Zamanlar sahne başlangıcına göredir.
      </p>
      {error && <p className="warn">{error}</p>}
      {gap !== null && (
        <p className="coverageNotice" role="status">
          <TriangleAlert /> {timecode(start + gap, true)} · Altyazısız bölümde ses algılandı. Kaydı
          dinleyip eksik sözler için satır ekle.
        </p>
      )}
      <fieldset className="cuelist" disabled={!!busy}>
        {cues.map((c, i) => (
          <div key={i}>
            <div className="cue">
              <label>
                Başlangıç
                <input
                  aria-label={'Başlangıç ' + (i + 1)}
                  type="number"
                  step=".1"
                  value={c.from}
                  onChange={(e) => patch(i, { from: tick(+e.target.value) })}
                />
              </label>
              <label>
                Bitiş
                <input
                  aria-label={'Bitiş ' + (i + 1)}
                  type="number"
                  step=".1"
                  value={c.to}
                  onChange={(e) => patch(i, { to: tick(+e.target.value) })}
                />
              </label>
              <label>
                Metin
                <textarea
                  maxLength={150}
                  rows={2}
                  value={c.text}
                  onChange={(e) => patch(i, { text: e.target.value })}
                />
              </label>
              <button
                className="icon"
                title="Satırı sil"
                onClick={() => set(cues.filter((_, k) => k !== i))}
              >
                <Trash2 />
              </button>
            </div>
            {errors[i] && (
              <p className="warn">
                <TriangleAlert />
                {timecode(start + c.from, true)} · {errors[i]}
              </p>
            )}
          </div>
        ))}
      </fieldset>
      {crossRisk && !errors.some(Boolean) && (
        <p className="warn">
          {timecode(start + (cues[0]?.from || 0), true)} – {timecode(start + next, true)} · Satırlar
          arasında riskli ifade var. {crossRisk}
        </p>
      )}
      {blocked && !crossRisk && (
        <p className="warn">Dosya indirmek için projeyi kontrol et. {blocked}</p>
      )}
      <footer className="cueActions">
        <button
          disabled={!!busy || next >= scene.seconds || cues.length >= 1000}
          onClick={() =>
            set([...cues, { from: next, to: Math.min(scene.seconds, tick(next + 3)), text: '' }])
          }
        >
          <Plus />
          Satır ekle
        </button>
        <span className="grow" />
        {['SRT', 'VTT'].map((f) => (
          <button
            key={f}
            disabled={disabled || !cues.length || !!blocked}
            onClick={() =>
              download(
                new Blob([subtitles([{ ...scene, cues }], f === 'VTT')], {
                  type: 'text/plain;charset=utf-8',
                }),
                scene.title + '.' + f.toLowerCase(),
              )
            }
          >
            <Download />
            {f}
          </button>
        ))}
        <button
          disabled={disabled}
          className="primary"
          onClick={() => {
            apply(cues)
            close()
          }}
        >
          Uygula
        </button>
      </footer>
    </Dialog>
  )
}
