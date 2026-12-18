import { useEffect, useRef, useState } from 'react'
import { Scissors, Mic, Square, Play, Pencil, TriangleAlert } from 'lucide-react'
import { type Scene, type Cue, tick, precise, replaceRange, risk } from './model'
import { decode, prepareVoice } from './media'
import { Wave } from './wave'
import { Dialog } from './ui'
import { capture, shortfall, stopTracks, type Take } from './recording'
import { Meter, microphone } from './microphone'
import { finishSession } from './storage'
import { meter } from './metrics'

type Range = { from: number; to: number }
// Pick a sentence, check both sides by ear, then either cut it or read it again.
// The original recording stays as it is; only the scene list changes, in one undo step.
export function SentencePanel({
  projectId,
  rescue,
  scenes,
  index,
  extra,
  apply,
  editText,
  close,
}: {
  projectId: string
  rescue: (take: Take) => void
  scenes: Scene[]
  index: number
  extra: string
  apply: (scenes: Scene[], at: number, session?: string) => Promise<void>
  editText: (cues: Cue[]) => void
  close: () => void
}) {
  const scene = scenes[index]
  const cues = scene.cues ?? []
  const [picked, pick] = useState(cues.length ? 0 : -1)
  const [range, setRange] = useState<Range>(() =>
    cues[0] ? { from: cues[0].from, to: cues[0].to } : { from: 0, to: Math.min(scene.seconds, 2) },
  )
  const [text, write] = useState(cues[0]?.text ?? '')
  const [mode, setMode] = useState<'' | 'cut' | 'read'>('')
  const [reading, setReading] = useState<{ voice: Blob; seconds: number } | null>(null)
  const [busy, wait] = useState(false)
  const session = useRef<string | undefined>(undefined)
  const [recording, setRecording] = useState(false)
  const [error, fail] = useState('')
  const ctx = useRef<AudioContext | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const cancelled = useRef(false)
  const [playing, setPlaying] = useState('')
  useEffect(
    () => () => {
      cancelled.current = true
      if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop()
      void ctx.current?.close()
    },
    [],
  )
  function choose(i: number) {
    pick(i)
    setRange({ from: cues[i].from, to: cues[i].to })
    write(cues[i].text)
    setReading(null)
    setMode('')
  }
  function stop() {
    void ctx.current?.close()
    ctx.current = null
    setPlaying('')
  }
  // Play parts of the original scene audio, one after another, e.g. the two sides of a cut.
  async function play(name: string, parts: (Range | Blob)[]) {
    stop()
    if (!scene.voice) return
    const c = (ctx.current = new AudioContext())
    setPlaying(name)
    const original = await decode(scene.voice)
    let when = c.currentTime + 0.05
    for (const p of parts) {
      const src = c.createBufferSource()
      const gain = c.createGain()
      src.connect(gain).connect(c.destination)
      if (p instanceof Blob) {
        src.buffer = await decode(p)
        src.start(when)
        when += src.buffer.duration
      } else if (p.to > p.from) {
        src.buffer = original
        gain.gain.value = scene.gain ?? 1
        src.start(when, (scene.trim || 0) + p.from, p.to - p.from)
        when += p.to - p.from
      }
    }
    setTimeout(() => ctx.current === c && stop(), (when - c.currentTime) * 1000 + 100)
  }
  async function discard() {
    if (!session.current) return true
    if (!confirm('Uygulanmamış yeni okuma silinsin mi?')) return false
    wait(true)
    try {
      await finishSession(session.current)
      session.current = undefined
      setReading(null)
      return true
    } catch {
      fail('Geçici kayıt silinemedi. Sayfayı yenileyip kurtarma ekranını kontrol et.')
      return false
    } finally {
      wait(false)
    }
  }
  async function leave() {
    if (!recording && !busy && (await discard())) close()
  }
  async function record() {
    if (!(await discard())) return
    stop()
    fail('')
    wait(true)
    let stream: MediaStream | undefined
    try {
      stream = await microphone()
      if (cancelled.current) return stopTracks(stream)
      const r = (recorder.current = new MediaRecorder(stream))
      await capture(
        r,
        projectId,
        scene.id,
        async (take) => {
          recorder.current = null
          setRecording(false)
          wait(true)
          if (cancelled.current) {
            cancelled.current = false
            if (take.stored)
              await finishSession(take.session.id).catch(() =>
                fail('Geçici kaydı kurtarma ekranından silebilirsin.'),
              )
            return
          }
          if (!take.file.size) return fail('Ses kaydı alınamadı.')
          if (take.reason) return rescue(take)
          try {
            const voice = await prepareVoice(take.file)
            const b = await decode(voice.voice)
            if (shortfall(take.session, b.duration)) return rescue(take)
            session.current = take.session.id
            setReading({ voice: voice.voice, seconds: Math.max(0.1, tick(b.duration)) })
          } catch {
            rescue({ ...take, reason: 'Yeni okuma açılamadı.' })
          }
        },
        () => {
          meter.retake()
          setRecording(true)
          wait(false)
        },
      )
    } catch {
      stopTracks(stream)
      fail('Mikrofon açılamadı. Özgün kayıt ve işaretler değişmedi.')
    } finally {
      wait(false)
    }
  }
  function finish(cancel: boolean) {
    const r = recorder.current
    if (!r || r.state === 'inactive') return
    cancelled.current = cancel
    r.stop()
  }
  const result =
    mode &&
    replaceRange(
      scenes,
      index,
      range.from,
      range.to,
      mode === 'read' ? (reading ?? undefined) : undefined,
    )
  const pad = 2
  const before = { from: Math.max(0, range.from - pad), to: range.from }
  const after = { from: range.to, to: Math.min(scene.seconds, range.to + pad) }
  const textWarning = risk(text, extra)
  return (
    <Dialog title={'Cümle düzelt · ' + scene.title} close={leave} locked={recording || busy} wide>
      <div className="sentenceEdit" inert={busy || recording || !!reading}>
        {cues.length > 0 ? (
          <ol className="sentences">
            {cues.map((c, i) => (
              <li key={i}>
                <button aria-pressed={picked === i} onClick={() => choose(i)}>
                  <small>{precise(c.from)}</small> {c.text}
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p>Bu sahnede altyazı yok. Aralığı dalga biçiminde seç.</p>
        )}
        {picked >= 0 && (
          <>
            <h3>
              <Pencil /> Metni düzelt · ses değişmez
            </h3>
            <div className="row">
              <input
                aria-label="Cümle metni"
                maxLength={150}
                value={text}
                onChange={(e) => write(e.target.value)}
              />
              <button
                disabled={!text.trim() || !!textWarning || text === cues[picked].text}
                onClick={() =>
                  editText(cues.map((c, i) => (i === picked ? { ...c, text: text.trim() } : c)))
                }
              >
                Metni kaydet
              </button>
            </div>
            {textWarning && <p className="warn">{textWarning}</p>}
          </>
        )}
        {scene.voice ? (
          <>
            <h3>
              <Scissors /> Ses aralığı · {precise(range.from)} – {precise(range.to)}
            </h3>
            <Wave
              blob={scene.voice}
              trim={(scene.trim || 0) + range.from}
              seconds={tick(range.to - range.from)}
              playing={false}
              select={(a, b) => {
                const from = tick(Math.max(0, a - (scene.trim || 0)))
                setRange({
                  from,
                  to: tick(Math.min(scene.seconds, Math.max(from + 0.1, b - (scene.trim || 0)))),
                })
                setReading(null)
              }}
            />
            <div className="pair">
              <label>
                Başlangıç (sn)
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={scene.seconds}
                  value={range.from}
                  onChange={(e) =>
                    setRange({
                      ...range,
                      from: tick(Math.max(0, Math.min(range.to - 0.1, +e.target.value))),
                    })
                  }
                />
              </label>
              <label>
                Bitiş (sn)
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={scene.seconds}
                  value={range.to}
                  onChange={(e) =>
                    setRange({
                      ...range,
                      to: tick(Math.min(scene.seconds, Math.max(range.from + 0.1, +e.target.value))),
                    })
                  }
                />
              </label>
            </div>
            <div className="row">
              {(
                [
                  ['before', 'Öncesi', [before]],
                  ['range', 'Seçim', [range]],
                  ['after', 'Sonrası', [after]],
                  ['joined', 'Kesimden sonra', [before, after]],
                ] as const
              ).map(([name, label, parts]) => (
                <button key={name} onClick={() => (playing === name ? stop() : play(name, [...parts]))}>
                  {playing === name ? <Square /> : <Play />}
                  {label}
                </button>
              ))}
            </div>
            <div className="segments">
              <button aria-pressed={mode === 'cut'} onClick={() => setMode('cut')}>
                <Scissors /> Sesten kes
              </button>
              <button aria-pressed={mode === 'read'} onClick={() => setMode('read')}>
                <Mic /> Yeniden oku
              </button>
            </div>
          </>
        ) : (
          <p>Bu sahnede ses yok. Kesmek veya yeniden okumak için önce kayıt ekle.</p>
        )}
      </div>
      {scene.voice && (
        <>
          {recording && recorder.current && <Meter stream={recorder.current.stream} />}
          {mode === 'read' && (
            <div className="row">
              {recording ? (
                <>
                  <button className="record stop" onClick={() => finish(false)}>
                    <Square fill="currentColor" /> Kaydı bitir
                  </button>
                  <button onClick={() => finish(true)}>İptal et</button>
                </>
              ) : (
                <button className="record" disabled={busy} onClick={record}>
                  <Mic /> {reading ? 'Tekrar oku' : 'Okumaya başla'}
                </button>
              )}
              {reading && (
                <>
                  <span className="grow" />
                  <button
                    onClick={() => (playing === 'old' ? stop() : play('old', [before, range, after]))}
                  >
                    <Play /> Önce
                  </button>
                  <button
                    onClick={() =>
                      playing === 'new' ? stop() : play('new', [before, reading.voice, after])
                    }
                  >
                    <Play /> Sonra · {reading.seconds.toFixed(1)} sn
                  </button>
                </>
              )}
            </div>
          )}
          {error && <p className="warn">{error}</p>}
          {result && (
            <div className="answer">
              <b>
                Süre farkı {result.delta > 0 ? '+' : ''}
                {result.delta.toFixed(1)} sn · sonraki altyazı, işaret ve bölümler aynı kadar kayar
              </b>
              {result.conflicts.split.length > 0 && (
                <p className="warn">
                  <TriangleAlert /> {result.conflicts.split.length} altyazı satırı aralığın kenarından
                  bölünüyor.
                </p>
              )}
              {(result.conflicts.marks.length > 0 || result.conflicts.links.length > 0) && (
                <p className="warn">
                  <TriangleAlert /> Aralıktaki {result.conflicts.marks.length} işaret ve{' '}
                  {result.conflicts.links.length} kod bağlantısı kaldırılacak.
                </p>
              )}
              <p>Özgün kayıt değişmez. Geri al ile tek adımda dönebilirsin.</p>
            </div>
          )}
          <footer>
            <button disabled={busy || recording} onClick={leave}>
              Vazgeç
            </button>
            <button
              className="primary"
              disabled={busy || !result || (mode === 'read' && !reading) || recording}
              onClick={async () => {
                if (!result) return
                stop()
                wait(true)
                try {
                  await apply(result.scenes, result.at, session.current)
                  session.current = undefined
                  close()
                } catch {
                  fail('Değişiklik kaydedilemedi. Özgün ses korunuyor. Alanı ve metni kontrol et.')
                } finally {
                  wait(false)
                }
              }}
            >
              {mode === 'read' ? 'Yeni okumayı uygula' : 'Kesimi uygula'}
            </button>
          </footer>
        </>
      )}
    </Dialog>
  )
}
