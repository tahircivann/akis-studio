import { uncoveredGaps, activeTicks } from './coverage'
import {
  type Term,
  suggestedTerms,
  termChanges,
  applyTerms,
  mergeRange,
  cueIssues,
  issueText,
  context,
} from './terms'
import { useEffect, useRef, useState } from 'react'
import {
  Captions,
  Download,
  Plus,
  Trash2,
  TriangleAlert,
  WandSparkles,
  Headphones,
  Square,
  BookA,
  Undo2,
} from 'lucide-react'
import { type Cue, type Scene, subtitles, risk, riskAcross, tick, timecode } from './model'
import { decode, narrationCues } from './media'
import { Dialog, Select, Consent } from './ui'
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
  const [ignored, ignore] = useState<number[]>([])
  // Find spoken parts from the recording itself, so hand-written captions are checked too.
  useEffect(() => {
    if (!scene.voice) return
    let live = true
    decode(scene.voice).then((audio) => {
      if (!live) return
      const from = Math.round((scene.trim || 0) * audio.sampleRate)
      const pcm = audio
        .getChannelData(0)
        .subarray(from, from + Math.round(scene.seconds * audio.sampleRate))
      setActive(activeTicks(pcm, audio.sampleRate))
    })
    return () => {
      live = false
    }
  }, [scene.voice, scene.trim, scene.seconds])
  const gaps = uncoveredGaps(active, cues, scene.seconds).filter((g) => !ignored.includes(g.at))
  const [range, setRange] = useState<{ from: number; to: number } | null>(null)
  const [loop, setLoop] = useState<{ from: number; to: number } | null>(null)
  const player = useRef<AudioContext | null>(null)
  const [terms, setTerms] = useState<(Term & { ok: boolean })[]>(() => {
    const saved = JSON.parse(localStorage.getItem('akis-terms') || 'null') as Term[] | null
    return [
      ...(saved ?? []).map((t) => ({ ...t, ok: true })),
      ...suggestedTerms
        .filter((t) => !saved?.some((x) => x.from === t.from))
        .map((t) => ({ ...t, ok: false })),
    ]
  })
  const [preview, showPreview] = useState(false)
  const [before, remember] = useState<Cue[] | null>(null)
  const approved = terms.filter((t) => t.ok && t.from.trim() && t.to.trim())
  const termWarning = riskAcross(
    approved.flatMap((t) => [t.from, t.to]),
    extra,
  )
  const diff = termChanges(cues, approved)
  function saveTerms(next: typeof terms) {
    setTerms(next)
    if (
      riskAcross(
        next.filter((t) => t.ok).flatMap((t) => [t.from, t.to]),
        extra,
      )
    )
      return
    localStorage.setItem(
      'akis-terms',
      JSON.stringify(next.filter((t) => t.ok && t.from.trim()).map(({ from, to }) => ({ from, to }))),
    )
  }
  function stopLoop() {
    player.current?.close()
    player.current = null
    setLoop(null)
  }
  async function listen(r: { from: number; to: number }) {
    stopLoop()
    if (!scene.voice) return
    const ctx = (player.current = new AudioContext())
    const audio = await decode(scene.voice)
    if (player.current !== ctx) return
    const src = ctx.createBufferSource()
    const gain = ctx.createGain()
    gain.gain.value = scene.gain ?? 1
    src.buffer = audio
    src.loop = true
    src.loopStart = (scene.trim || 0) + r.from
    src.loopEnd = (scene.trim || 0) + r.to
    src.connect(gain).connect(ctx.destination)
    src.start(0, src.loopStart)
    setLoop(r)
  }
  useEffect(
    () => () => {
      void player.current?.close()
    },
    [],
  )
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
  async function transcribe(part: { from: number; to: number } | null = null) {
    stopLoop()
    setRange(part)
    const shift = part?.from ?? 0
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
        const length = part ? part.to - part.from : scene.seconds
        const chunks = out?.chunks?.length
          ? out.chunks
          : [{ text: out?.text || '', timestamp: [0, length] }]
        const list: Cue[] = []
        for (const chunk of chunks) {
          const from = Math.max(list.at(-1)?.to || shift, tick(shift + (chunk.timestamp[0] ?? 0)))
          const to = Math.min(shift + length, tick(shift + (chunk.timestamp[1] ?? length)))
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
        else if (part) {
          // Only the chosen range changes. Other lines, including hand edits, stay.
          set((prev) => mergeRange(prev, part.from, part.to, list))
          setActive((prev) =>
            [
              ...prev.filter((t) => t < part.from * 10 || t >= part.to * 10),
              ...(data.active || []).map((t) => t + Math.round(part.from * 10)),
            ].sort((a, b) => a - b),
          )
        } else {
          set(list)
          setActive(data.active || [])
        }
        cancel()
      }
      const audio = await decode(scene.voice!)
      if (worker.current !== w) return
      const end = part ? part.to : scene.seconds
      const seconds = Math.min(end - shift, audio.duration - (scene.trim || 0) - shift)
      if (seconds <= 0) throw Error('Seçimde ses yok.')
      // Read a copy of the samples. The recording itself is never changed.
      const ctx = new OfflineAudioContext(1, Math.ceil(seconds * 16000), 16000)
      const src = ctx.createBufferSource()
      src.buffer = audio
      src.connect(ctx.destination)
      src.start(0, (scene.trim || 0) + shift, seconds)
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
  const issues = cueIssues(cues, scene.seconds)
  const errors = cues.map((c, i) => risk(c.text, extra) || (issues[i] ? issueText[issues[i]] : ''))
  function insertAt(from: number, to: number) {
    const cue = { from: tick(from), to: tick(Math.min(to, from + 4, scene.seconds)), text: '' }
    set([...cues, cue].sort((a, b) => a.from - b.from))
  }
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
          <button className="primary" disabled={!scene.voice} onClick={() => transcribe()}>
            <WandSparkles />
            {cues.length ? 'Yeniden yazıya dök' : 'Yazıya dök'}
          </button>
        )}
        {!busy && scene.notes.trim() && (
          <button
            title="Konuşma notları cümle cümle altyazı olur; kayıt varsa sese hizalanır"
            onClick={async () => set(await narrationCues(scene))}
          >
            <Captions /> Konuşma metninden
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
      {termWarning && <p className="warn">Sözlük kaydedilmedi. {termWarning}</p>}
      {error && <p className="warn">{error}</p>}
      {busy && range && (
        <p>
          Yalnız {timecode(start + range.from, true)} – {timecode(start + range.to, true)} aralığı
          yeniden yazılıyor. Diğer satırlar ve ses kaydı değişmez.
        </p>
      )}
      {gaps.length > 0 && (
        <div className="coverageNotice" role="status">
          <p>
            <TriangleAlert /> {gaps.length} altyazısız bölümde ses algılandı. Önceki ve sonraki cümleyle
            dinle, eksik sözler için satır ekle. Gürültüyse yok say.
          </p>
          {gaps.map((g) => (
            <div key={g.at} className="row">
              <b>{timecode(start + g.at, true)}</b>
              <span className="grow" />
              <button
                onClick={() => (loop ? stopLoop() : listen(context(cues, g.from, g.to, scene.seconds)))}
              >
                {loop ? <Square /> : <Headphones />}
                {loop ? 'Durdur' : 'Dinle'}
              </button>
              <button onClick={() => insertAt(g.at, g.to)}>
                <Plus />
                Araya satır ekle
              </button>
              <button disabled={!!busy} onClick={() => transcribe({ from: g.from, to: g.to })}>
                <WandSparkles />
                Bu aralığı yaz
              </button>
              <button onClick={() => ignore([...ignored, g.at])}>Yok say</button>
            </div>
          ))}
        </div>
      )}
      <details className="terms">
        <summary>
          <BookA /> Terim listesi · {approved.length} onaylı
        </summary>
        <p>Yalnız onayladığın terimler kullanılır. Liste bu tarayıcıda saklanır.</p>
        {terms.map((t, i) => (
          <div key={i} className="row">
            <Consent
              checked={t.ok}
              onChange={(ok) => saveTerms(terms.map((x, k) => (k === i ? { ...x, ok } : x)))}
            >
              {''}
            </Consent>
            <input
              aria-label="Duyulan"
              value={t.from}
              maxLength={40}
              onChange={(e) =>
                saveTerms(terms.map((x, k) => (k === i ? { ...x, from: e.target.value } : x)))
              }
            />
            →
            <input
              aria-label="Yazılış"
              value={t.to}
              maxLength={40}
              onChange={(e) =>
                saveTerms(terms.map((x, k) => (k === i ? { ...x, to: e.target.value } : x)))
              }
            />
          </div>
        ))}
        <div className="row">
          <button onClick={() => saveTerms([...terms, { from: '', to: '', ok: true }])}>
            <Plus />
            Terim ekle
          </button>
          <span className="grow" />
          <button disabled={!diff.length} onClick={() => showPreview(true)}>
            Farkları göster · {diff.length}
          </button>
          {before && (
            <button
              onClick={() => {
                set(before)
                remember(null)
              }}
            >
              <Undo2 />
              Toplu değişikliği geri al
            </button>
          )}
        </div>
        {preview && diff.length > 0 && (
          <div className="answer">
            {diff.map((d) => (
              <p key={d.index}>
                <s>{d.before}</s>
                <br />
                {d.after}
              </p>
            ))}
            <footer>
              <button onClick={() => showPreview(false)}>Vazgeç</button>
              <button
                className="primary"
                onClick={() => {
                  remember(cues)
                  set(cues.map((c) => ({ ...c, text: applyTerms(c.text, approved) })))
                  showPreview(false)
                }}
              >
                {diff.length} satırı değiştir
              </button>
            </footer>
          </div>
        )}
      </details>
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
              {scene.voice && (
                <button
                  className="icon"
                  title="Önceki ve sonraki cümleyle dinle"
                  onClick={() =>
                    loop ? stopLoop() : listen(context(cues, c.from, c.to, scene.seconds))
                  }
                >
                  {loop ? <Square /> : <Headphones />}
                </button>
              )}
              {scene.voice && (
                <button
                  className="icon"
                  title="Yalnız bu aralığı yeniden yazıya dök"
                  disabled={!!busy || issues[i] === 'zero' || issues[i] === 'outside'}
                  onClick={() => transcribe({ from: c.from, to: c.to })}
                >
                  <WandSparkles />
                </button>
              )}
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
          onClick={() => insertAt(next, scene.seconds)}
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
            stopLoop()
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
