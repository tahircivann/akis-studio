import { DemoPanel } from './demo-panel'
import { capture, shortfall, stopTracks, type Take } from './recording'
import { Meter, MicrophoneDialog, microphone } from './microphone'
import { Space } from './recovery'
import { Wave } from './wave'
import { EditHistory } from './history'
import { clipCues, tick, precise, styled } from './model'
import { CaptionPanel } from './captions'
import { PlanPanel } from './planner'
import { MarkPanel } from './markpanel'
import { diagramFor } from './diagram'
import { markKeys, markTypes, clipMarks, nextEvent, type Mark, type MarkType } from './marks'
import { clipCode } from './code'
import { CodePanel } from './codepanel'
import { SentencePanel } from './sentence'
import { StylePanel } from './stylepanel'
import { DiagramPanel } from './diagrampanel'
import { meter } from './metrics'
import { useMemo, useEffect, useRef, useState, lazy, Suspense, type CSSProperties } from 'react'
import {
  Undo2,
  Redo2,
  Captions,
  Mic2,
  Monitor,
  ArrowUpFromLine,
  Plus,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudCheck,
  Copy,
  Maximize,
  Minimize,
  Mic,
  Minus,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Box,
  Film,
  Expand,
  GripVertical,
  AudioLines,
  Scissors,
  TriangleAlert,
  Download,
  ListChecks,
  Flag,
  Code2,
  Workflow,
  FileCode,
  TextSelect,
  Palette,
} from 'lucide-react'
import {
  type Project,
  type Scene,
  type Kind,
  demoName,
  pad,
  clock,
  templates,
  at,
  duration,
  uid,
  checkProject,
  splitScene,
} from './model'
import { prepareVoice, playVoices, decode, narrationCues, withRecording } from './media'
import { Prompter } from './prompter'
import { measuredWpm, defaultWpm } from './plan'
import { suggestSeconds, scaleMarks } from './script'
import { download } from './storage'
import { type Settings } from './sections'
import { Art, Select, Dialog, EditableName, Confirm } from './ui'
// The YAML window and its parser load on first use.
const YamlPanel = lazy(() => import('./yamlpanel').then((m) => ({ default: m.YamlPanel })))
type Props = {
  vertical: boolean
  setVertical: (next: boolean) => void
  p: Project
  change: (p: Project) => void
  commitVoice: (p: Project, session?: string) => Promise<void>
  rescue: (take: Take) => void
  quickStart: (blank: boolean) => void
  create: () => void
  publish: () => void
  settings: Settings
  blockNames?: (names: string[]) => void
  saved: string
  rollback?: () => void
  lock: (v: boolean) => void
}
export function Editor({
  vertical,
  setVertical,
  p,
  change: saveProject,
  commitVoice,
  rescue,
  quickStart,
  create,
  publish,
  settings,
  blockNames,
  saved,
  rollback,
  lock,
}: Props) {
  const ss = p.scenes,
    total = duration(ss)
  const displayScenes = useMemo(() => styled(p, ss), [ss, p.theme, p.sfx])
  const sceneKey = 'akis-scene-' + p.id
  const [simple, setSimple] = useState(() => !!localStorage.getItem('akis-quick-' + p.id))
  const [pos, seek] = useState(() => {
      const last = localStorage.getItem(sceneKey)
      const i = ss.findIndex((scene) => scene.id === last)
      return i > 0 ? duration(ss.slice(0, i)) : 0
    }),
    [playing, play] = useState(false),
    [mute, muteAudio] = useState(false),
    [full, expand] = useState(false)
  const { index, offset, start } = at(ss, pos),
    s = ss[index]
  useEffect(() => {
    localStorage.setItem(sceneKey, s.id)
  }, [sceneKey, s.id])
  const [retry, setRetry] = useState(false)
  const [paused, pauseRecording] = useState(false)
  const [rehearsal, rehearse] = useState<number | null>(null)
  const [flashed, flash] = useState('')
  useEffect(() => {
    if (!flashed) return
    const id = setTimeout(() => flash(''), 700)
    return () => clearTimeout(id)
  }, [flashed])
  const [rec, recording] = useState<number | null>(null),
    [busy, wait] = useState(false),
    [err, fail] = useState(''),
    [dialog, show] = useState('')
  const input = useRef<HTMLInputElement>(null),
    player = useRef<HTMLDivElement>(null),
    track = useRef<HTMLDivElement>(null)
  const context = useRef<AudioContext | null>(null),
    recorder = useRef<MediaRecorder | null>(null),
    timer = useRef(0),
    drag = useRef(-1),
    recTime = useRef(0),
    recMarks = useRef<Mark[]>([])
  const locked = rec !== null || busy
  const disabled = playing || locked
  const warn = useMemo(() => checkProject(p, settings.extra), [p, settings.extra])
  // The speaker's own pace when recordings exist, else the plan's, else a calm Turkish pace.
  const wpm = measuredWpm(p.scenes) ?? p.plan?.wpm ?? defaultWpm
  useEffect(() => {
    lock(locked)
    return () => lock(false)
  }, [locked, lock])
  useEffect(() => {
    const fullscreen = () => expand(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', fullscreen)
    return () => {
      document.removeEventListener('fullscreenchange', fullscreen)
      clearInterval(timer.current)
      recorder.current?.stream.getTracks().forEach((t) => t.stop())
      context.current?.close()
    }
  }, [])
  useEffect(() => {
    const el = track.current?.children[index] as HTMLElement | undefined
    if (
      el &&
      track.current &&
      (el.offsetLeft < track.current.scrollLeft ||
        el.offsetLeft + el.offsetWidth > track.current.scrollLeft + track.current.clientWidth)
    )
      track.current.scrollTo({ left: el.offsetLeft, behavior: 'smooth' })
  }, [index])
  function stop() {
    const ctx = context.current
    context.current = null
    if (ctx) void ctx.close()
    play(false)
  }
  function jump(t: number) {
    if (locked) return
    stop()
    seek(Math.max(0, Math.min(t, total)))
  }
  const history = useRef(new EditHistory()).current
  function change(next: Project, group = '') {
    history.push({ project: p, pos }, group)
    saveProject(next)
  }
  function undo(redo = false) {
    if (disabled) return
    const next = history.step({ project: p, pos }, redo)
    if (next) {
      seek(next.pos)
      saveProject(next.project)
    }
  }
  const sceneStart = (i: number) => duration(ss.slice(0, i))
  function update(scenes: Scene[], selected = index) {
    const point = duration(scenes.slice(0, selected))
    seek(point)
    change({ ...p, scenes })
  }
  function patch(changes: Partial<Scene>, group = '') {
    if ('voice' in changes) changes.cues = []
    else if ('seconds' in changes || 'trim' in changes) {
      const shift = (changes.trim ?? s.trim ?? 0) - (s.trim ?? 0),
        length = changes.seconds ?? s.seconds
      // A change that brings its own (scaled) cues or marks keeps them.
      if (s.cues && !('cues' in changes)) changes.cues = clipCues(s.cues, shift, length)
      if (s.marks && !('marks' in changes)) changes.marks = clipMarks(s.marks, shift, length)
      if (s.code) changes.code = clipCode(s.code, shift, length)
      // Trimming the start of the recording moves every sentence start with it.
      if (s.said && shift && !('said' in changes))
        changes.said = s.said.map((t) => Math.max(0, Math.round((t - shift) * 100) / 100))
    }
    const scenes = ss.map((scene, i) => (i === index ? { ...scene, ...changes } : scene))
    change(
      { ...p, scenes },
      group ||
        (changes.title !== undefined
          ? s.id + 'title'
          : changes.notes !== undefined
            ? s.id + 'notes'
            : ''),
    )
    if (changes.seconds !== undefined) seek(start)
  }
  function move(from: number, to: number) {
    if (from < 0 || from >= ss.length || to < 0 || to >= ss.length || to === from || disabled) return
    const scenes = ss.slice()
    scenes.splice(to, 0, ...scenes.splice(from, 1))
    update(scenes, to)
  }
  function insert(copy: boolean) {
    if (ss.length >= 40) return
    const scenes = ss.slice()
    scenes.splice(
      index + 1,
      0,
      copy
        ? { ...s, id: uid() }
        : { id: uid(), title: 'Yeni sahne', kind: 'flow', seconds: 10, notes: '' },
    )
    update(scenes, index + 1)
  }
  async function toggle(silent = mute, from = pos, until = total, single = false) {
    if (playing && silent === mute) {
      stop()
      return
    }
    if (playing) stop()
    if (locked) return
    fail('')
    if (from >= total) from = 0
    seek(from)
    play(true)
    if (!window.AudioContext) {
      play(false)
      fail('Bu tarayıcı Web Audio desteklemiyor.')
      return
    }
    const ctx = (context.current = new AudioContext())
    try {
      await ctx.resume()
      const end = single ? start + s.seconds : until
      const epoch = silent
        ? ctx.currentTime
        : await playVoices(ctx, single ? [displayScenes[index]] : displayScenes, single ? 0 : from)
      const tick = () => {
        if (context.current !== ctx) return
        const t = from + ctx.currentTime - epoch
        seek(single && t >= end ? start : Math.min(end, t))
        if (t >= end) stop()
        else requestAnimationFrame(tick)
      }
      tick()
    } catch {
      if (context.current === ctx) {
        stop()
        fail('Ses oynatılamadı. Kayıtları kontrol et.')
      }
    }
  }
  // Play only the opening once the plan panel has swapped it in.
  useEffect(() => {
    if (rehearsal === null) return
    rehearse(null)
    const i = Math.max(
      0,
      ss.findIndex((x) => x.part === 'opening'),
    )
    const from = sceneStart(i)
    toggle(mute, from, Math.min(total, from + rehearsal))
  }, [rehearsal])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const type = markKeys[e.key]
      if (
        type &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        (rec !== null || playing) &&
        !(e.target as HTMLElement)?.closest('input,textarea,select')
      ) {
        e.preventDefault()
        if (rec !== null) {
          if (paused || recMarks.current.length >= 500 || e.repeat) return
          const t = tick(recTime.current)
          recMarks.current.push(nextEvent(type, recMarks.current, diagramFor(s), t, uid().slice(0, 8)))
          flash(type)
        } else if (offset < s.seconds - 0.05) {
          patch(
            {
              marks: [
                ...(s.marks ?? []),
                nextEvent(type, s.marks ?? [], diagramFor(s), tick(offset), uid().slice(0, 8)),
              ],
            },
            s.id + 'marks',
          )
          flash(type)
        }
        return
      }
      if (
        (e.metaKey || e.ctrlKey) &&
        ['z', 'y'].includes(e.key.toLowerCase()) &&
        !document.querySelector('dialog[open]') &&
        !(e.target as HTMLElement)?.closest('input,textarea,select')
      ) {
        e.preventDefault()
        undo(e.shiftKey || e.key.toLowerCase() === 'y')
        return
      }
      if (
        dialog ||
        document.querySelector('dialog[open]') ||
        locked ||
        (e.target as HTMLElement)?.closest('button,input,textarea,select')
      )
        return
      if (e.code === 'Space') {
        e.preventDefault()
        toggle()
      }
      if (e.code === 'ArrowRight') jump(pos + 1)
      if (e.code === 'ArrowLeft') jump(pos - 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function attach(file: Blob, take?: Take) {
    wait(true)
    fail('')
    try {
      const voice = await prepareVoice(file)
      if (take && shortfall(take.session, (await decode(file)).duration)) return rescue(take)
      // The narration becomes captions, timed to what was just said, and the animations
      // move with the sentences they belong to (S45).
      const taken = await withRecording(
        s,
        voice,
        take && recMarks.current.length ? recMarks.current : undefined,
      )
      const next = {
        ...taken,
        marks: taken.marks?.filter((m) => m.t < voice.seconds),
        code: s.code ? clipCode(s.code, 0, voice.seconds) : undefined,
      }
      const scenes = ss.map((scene, i) => (i === index ? next : scene))
      await commitVoice({ ...p, scenes }, take?.session.id).catch(() => {
        throw Error('Ses kaydedilemedi. Tarayıcıda yer açıp yeniden dene.')
      })
      history.push({ project: p, pos })
      setRetry(false)
      seek(start)
    } catch (e) {
      if (take) return rescue({ ...take, reason: 'Yeni ses projeye eklenemedi.' })
      fail(
        e instanceof DOMException
          ? 'Ses dosyası okunamadı. MP3, WAV veya WebM dene.'
          : (e as Error).message,
      )
    } finally {
      wait(false)
    }
  }
  function pause() {
    const r = recorder.current
    if (r?.state === 'recording') {
      r.pause()
      pauseRecording(true)
    } else if (r?.state === 'paused') {
      r.resume()
      pauseRecording(false)
    }
  }
  async function record() {
    setRetry(false)
    if (s.voice) meter.retake()
    fail('')
    wait(true)
    let stream: MediaStream | undefined
    try {
      stream = await microphone()
      const r = new MediaRecorder(stream)
      recorder.current = r
      await capture(
        r,
        p.id,
        s.id,
        async (take) => {
          clearInterval(timer.current)
          recording(null)
          recorder.current = null
          show('')
          if (!take.file.size) fail('Ses kaydı alınamadı.')
          else if (take.reason) rescue(take)
          else await attach(take.file, take)
        },
        () => {
          wait(false)
          seek(start)
          recMarks.current = []
          recTime.current = 0
          recording(0)
          pauseRecording(false)
          let prev = performance.now(),
            elapsed = 0
          timer.current = window.setInterval(() => {
            const now = performance.now()
            if (r.state === 'recording') elapsed += (now - prev) / 1000
            prev = now
            recTime.current = elapsed
            recording(elapsed)
            if (elapsed >= 599 && r.state === 'recording') r.stop()
          }, 80)
        },
        () => recMarks.current,
      )
    } catch {
      stopTracks(stream)
      recorder.current = null
      setRetry(true)
      fail('Mikrofon açılamadı. Site iznini ve HTTPS veya localhost bağlantısını kontrol et.')
    } finally {
      wait(false)
    }
  }
  const close = () => show('')
  const remove = () => {
    update(
      ss.filter((_, i) => i !== index),
      Math.min(index, ss.length - 2),
    )
  }
  const recordControls = (
    <div className="recordGroup">
      {recorder.current && <Meter stream={recorder.current.stream} paused={paused} />}
      <div className="recControls">
        <button className="icon" title={paused ? 'Kayda devam et' : 'Kaydı duraklat'} onClick={pause}>
          {paused ? <Play /> : <Pause />}
        </button>
        <button
          className="record stop"
          onClick={() => {
            const r = recorder.current
            if (r && r.state !== 'inactive') r.stop()
          }}
        >
          <Square fill="currentColor" />
          Kaydı durdur · {clock(rec ?? 0)}
        </button>
        {dialog !== 'read' && (
          <button className="icon" title="Okuma ekranı" onClick={() => show('read')}>
            <Expand />
          </button>
        )}
      </div>
    </div>
  )
  const notes = (
    <textarea
      id={dialog === 'notes' ? 'genisNot' : 'notlar'}
      aria-label="Konuşma notları"
      maxLength={2500}
      placeholder="Sadece senin göreceğin konuşma notlarını yaz…"
      value={s.notes}
      onChange={(e) => patch({ notes: e.target.value })}
    />
  )
  const upload = (
    <button className="upload" title="Ses dosyası yükle" onClick={() => input.current?.click()}>
      <Upload />
      <span>Ses yükle</span>
    </button>
  )
  const recordButton = (
    <button className="record" onClick={() => (s.voice ? show('replace') : record())}>
      <Mic />
      {retry ? 'Yeniden dene' : 'Ses kaydet'}
    </button>
  )
  return (
    <>
      <div className="pageHead">
        <div className="project">
          <EditableName disabled={locked} name={p.name} change={(name) => change({ ...p, name })} />
          <span
            className={'saved ' + (warn || saved === 'Kaydedilemedi' ? 'error' : '')}
            title={warn || saved}
          >
            {warn ? <TriangleAlert /> : <CloudCheck />}
            {warn ? 'Gizlilik uyarısı' : saved}
          </span>
        </div>
        <button
          disabled={locked}
          onClick={() => {
            stop()
            show('plan')
          }}
        >
          <ListChecks />
          Sahne planı
        </button>
        <button
          disabled={locked}
          onClick={() => {
            stop()
            show('style')
          }}
        >
          <Palette />
          Stil
        </button>
        <button
          disabled={locked || !!warn}
          onClick={() => {
            stop()
            create()
          }}
        >
          <Plus />
          Yeni proje
        </button>
        <button
          disabled={locked || !!warn}
          className="primary"
          onClick={() => {
            stop()
            publish()
          }}
        >
          <ArrowUpFromLine />
          Dışa aktar
        </button>
      </div>
      {warn && (
        <p className="warn" role="alert">
          <span>Kayıt bekliyor. {warn} Düzelttiğinde otomatik kayıt devam eder.</span>
          {rollback && (
            <button
              onClick={() => {
                stop()
                rollback()
              }}
            >
              Taslağı geri al
            </button>
          )}
        </p>
      )}
      {err && (
        <p className="warn" role="alert">
          {err}
          {retry && s.voice && <button onClick={() => show('mic')}>Yeniden dene</button>}
          <button className="icon" onClick={() => fail('')}>
            ×
          </button>
        </p>
      )}
      <div className="workspace">
        <section className="panel preview" ref={player}>
          <div className={'screen' + (vertical ? ' portrait' : '')} onClick={() => toggle()}>
            <Art
              key={String(vertical)}
              vertical={vertical}
              scene={displayScenes[index]}
              index={index}
              t={rec ?? offset}
              playing={playing}
            />
            {flashed && <span className="markFlash">{markTypes[flashed as MarkType]}</span>}
            {rec !== null && (
              <span className="recording">
                {paused ? <Pause /> : <i />}
                {clock(rec)}
              </span>
            )}
          </div>
          <div className="controls">
            <input
              aria-label="Oynatma konumu"
              className="seek"
              type="range"
              min="0"
              max={total}
              step=".01"
              disabled={locked}
              value={rec !== null ? start + Math.min(s.seconds, rec) : pos}
              style={
                {
                  '--progress':
                    ((rec !== null ? start + Math.min(s.seconds, rec) : pos) / total) * 100 + '%',
                } as CSSProperties
              }
              onChange={(e) => jump(+e.target.value)}
            />
            <div className="time">
              <b>{clock(rec !== null ? start + rec : pos)}</b>
              <span>/</span>
              {precise(total)}
            </div>
            <div className="transport">
              <button
                className="icon"
                title="Önceki sahne"
                disabled={locked}
                onClick={() => jump(sceneStart(offset > 1 ? index : Math.max(0, index - 1)))}
              >
                <SkipBack />
              </button>
              <button
                className="play"
                title={playing ? 'Duraklat' : 'Oynat'}
                disabled={locked}
                onClick={() => toggle()}
              >
                {playing ? <Pause /> : <Play />}
              </button>
              <button
                className="icon"
                title="Sonraki sahne"
                disabled={locked}
                onClick={() => jump(sceneStart(Math.min(index + 1, ss.length)))}
              >
                <SkipForward />
              </button>
            </div>
            <div className="view">
              <button
                className="icon"
                title={mute ? 'Sesi aç' : 'Sesi kapat'}
                onClick={() => {
                  if (playing) toggle(!mute)
                  muteAudio(!mute)
                }}
              >
                {mute ? <VolumeX /> : <Volume2 />}
              </button>
              <button
                className="aspect"
                disabled={locked}
                title={vertical ? 'Yatay önizleme' : 'Shorts önizlemesi'}
                onClick={() => setVertical(!vertical)}
              >
                {vertical ? '9:16' : '16:9'}
              </button>
              <button
                className="icon"
                title="Tam ekran"
                disabled={locked}
                onClick={() =>
                  full
                    ? document.exitFullscreen()
                    : player.current?.requestFullscreen().catch(() => fail('Tam ekran desteklenmiyor.'))
                }
              >
                {full ? <Minimize /> : <Maximize />}
              </button>
            </div>
          </div>
        </section>
        <section className={'panel inspector' + (simple ? ' focused' : '')}>
          <header>
            <h2>
              {simple ? <Mic /> : <SlidersHorizontal />}
              {simple ? 'Seslendirme' : 'Sahne ayarları'}
            </h2>
            <button
              className="viewSwitch"
              disabled={disabled}
              aria-pressed={!simple}
              onClick={() => {
                if (simple) localStorage.removeItem('akis-quick-' + p.id)
                else localStorage.setItem('akis-quick-' + p.id, '1')
                setSimple(!simple)
              }}
            >
              {simple ? <SlidersHorizontal /> : <Mic />}
              {simple ? 'Ayarları aç' : 'Odaklan'}
            </button>
            <span className="num">
              {pad(index + 1)} <em>/ {pad(ss.length)}</em>
            </span>
          </header>
          <fieldset disabled={disabled}>
            {simple ? (
              <div className="sceneGuide">
                <strong>{s.title}</strong>
                <p>
                  {s.voice
                    ? 'Kaydını dinle, gerekirse düzenle. Hazır olduğunda dışa aktar.'
                    : 'Ses kaydet düğmesine bas ve bu sahneyi kendi sözlerinle anlat.'}
                </p>
              </div>
            ) : (
              <>
                <label>
                  Sahne başlığı
                  <input
                    value={s.title}
                    maxLength={64}
                    placeholder="Sahne başlığı"
                    onChange={(e) => patch({ title: e.target.value })}
                    onBlur={() => {
                      if (!s.title.trim()) patch({ title: 'Başlıksız sahne' })
                    }}
                  />
                </label>
                <div className="tools">
                  <label>
                    Animasyon
                    <Select
                      label="Animasyon"
                      icon={<Box />}
                      options={templates}
                      value={s.kind}
                      onChange={(kind) => patch({ kind: kind as Kind })}
                    />
                  </label>
                  <label>
                    Süre (sn)
                    <span className="stepper">
                      <button
                        className="icon"
                        title="Süreyi azalt"
                        disabled={s.seconds <= 0.1}
                        onClick={() => patch({ seconds: Math.max(0.1, tick(s.seconds - 1)) })}
                      >
                        <Minus />
                      </button>
                      <input
                        key={s.id + s.seconds}
                        type="number"
                        min={0.1}
                        max={600}
                        step="0.1"
                        defaultValue={s.seconds}
                        aria-label="Süre (sn)"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur()
                        }}
                        onBlur={(e) => {
                          const val = Math.min(
                            600,
                            Math.max(0.1, tick(Number(e.target.value) || s.seconds)),
                          )
                          e.target.value = String(val)
                          if (val !== s.seconds) patch({ seconds: val })
                        }}
                      />
                      <button
                        className="icon"
                        title="Süreyi artır"
                        disabled={s.seconds >= 600}
                        onClick={() => patch({ seconds: Math.min(600, tick(s.seconds + 1)) })}
                      >
                        <Plus />
                      </button>
                    </span>
                  </label>
                </div>
              </>
            )}
            <div className="notes">
              <div className="row">
                <label htmlFor="notlar">Konuşma notları</label>
                <button className="icon" title="Notları büyüt" onClick={() => show('notes')}>
                  <Expand />
                </button>
              </div>
              {notes}
              {s.notes.trim() && (
                <div className="scriptTools">
                  {!s.voice && Math.abs(suggestSeconds(s.notes, wpm) - s.seconds) >= 1.5 && (
                    <button
                      className="link"
                      disabled={locked}
                      title="Olaylar ve altyazılar sahneyle birlikte ölçeklenir"
                      onClick={() => {
                        const to = suggestSeconds(s.notes, wpm)
                        const k = to / s.seconds
                        patch({
                          seconds: to,
                          marks: scaleMarks(s.marks, s.seconds, to),
                          said: s.said?.map((t) => tick(t * k)),
                          cues: s.cues?.map((c) => ({
                            ...c,
                            from: tick(c.from * k),
                            to: Math.min(to, tick(c.to * k)),
                          })),
                        })
                      }}
                    >
                      Metin ~{suggestSeconds(s.notes, wpm)} sn · süreyi uydur
                    </button>
                  )}
                  <button
                    className="link"
                    disabled={locked}
                    title={
                      s.voice ? 'Kayıttaki konuşmaya hizalanır, cihazda' : 'Okuma hızına göre dağıtılır'
                    }
                    onClick={async () => patch({ cues: await narrationCues(s) })}
                  >
                    Metinden altyazı{s.cues?.length ? ' (yenile)' : ''}
                  </button>
                </div>
              )}
            </div>
          </fieldset>
          <div className="voice">
            <input
              type="file"
              ref={input}
              hidden
              accept="audio/*,.webm,.m4a"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) attach(f)
              }}
            />
            <div className="row">
              {simple && s.voice ? (
                <button
                  className="listen"
                  disabled={locked}
                  onClick={() => {
                    if (playing) stop()
                    else {
                      muteAudio(false)
                      toggle(false, start, total, true)
                    }
                  }}
                >
                  <Play />
                  {playing ? 'Durdur' : 'Kaydı dinle'}
                </button>
              ) : (
                <label>
                  {rec !== null
                    ? 'Kayıt'
                    : s.voice
                      ? 'Ses eklendi'
                      : simple
                        ? 'Sahne kaydı'
                        : 'Seslendirme'}
                </label>
              )}
              {rec === null && (
                <button
                  className="listen"
                  disabled={disabled || !!warn}
                  onClick={() => show('mic')}
                  title="Mikrofon seç ve prova yap"
                >
                  <Mic2 />
                  Prova
                </button>
              )}
              <Space />
            </div>
            {rec !== null ? (
              dialog === 'read' ? (
                <p>Okuma ekranında kayıt sürüyor.</p>
              ) : (
                recordControls
              )
            ) : busy ? (
              <p>Ses hazırlanıyor…</p>
            ) : (
              <fieldset disabled={playing || !!warn}>
                {s.voice ? (
                  <>
                    <button className="audio" onClick={() => show('trim')}>
                      <AudioLines />
                      Kaydı düzenle
                    </button>
                    <button className="icon" title="Kaydı sil" onClick={() => show('removeVoice')}>
                      <Trash2 />
                    </button>
                  </>
                ) : (
                  <>
                    {recordButton}
                    {upload}
                  </>
                )}
              </fieldset>
            )}
          </div>
          {simple && !ss.some((scene) => scene.voice) && !locked && (
            <div className="quickLinks">
              <span>{p.name === demoName ? 'Hazır örnek' : 'Kendi videon'}</span>
              <button disabled={playing || !!warn} onClick={() => quickStart(p.name === demoName)}>
                <Plus />
                {p.name === demoName ? 'Boş proje' : 'Hazır örnek'}
              </button>
            </div>
          )}
        </section>
      </div>
      <section className="panel timeline">
        <header>
          <h2>
            <Film />
            Zaman çizelgesi
          </h2>
          <small>{ss.length} sahne</small>
          <button
            className="add demoTool"
            disabled={disabled || !!warn || (!s.demo && ss.length >= 40)}
            onClick={() => show('demo')}
            title="Ekran demosu"
          >
            <Monitor />
            {s.demo ? 'Demoyu düzenle' : 'Ekran demosu'}
          </button>
          <span className="grow" />
          <div className="actions">
            <button
              className="icon"
              title="Geri al"
              disabled={disabled || !history.past.length}
              onClick={() => undo()}
            >
              <Undo2 />
            </button>
            <button
              className="icon"
              title="Yinele"
              disabled={disabled || !history.future.length}
              onClick={() => undo(true)}
            >
              <Redo2 />
            </button>
            <i />
            <button
              className="add captionsBtn"
              title="Cümle düzelt"
              disabled={disabled || !!warn}
              onClick={() => show('sentence')}
            >
              <TextSelect />
              <span>Cümle</span>
            </button>
            <button
              className="add captionsBtn"
              title="Diyagram"
              disabled={disabled}
              onClick={() => show('diagram')}
            >
              <Workflow />
              <span>Diyagram</span>
            </button>
            <button
              className="add captionsBtn"
              title="Projeyi YAML olarak düzenle"
              disabled={disabled}
              onClick={() => show('yaml')}
            >
              <FileCode />
              <span>YAML</span>
            </button>
            <button
              className="add captionsBtn"
              title="Kod"
              disabled={disabled}
              onClick={() => show('code')}
            >
              <Code2 />
              <span>Kod</span>
            </button>
            <button
              className="add captionsBtn"
              title="İşaretler"
              disabled={disabled}
              onClick={() => show('marks')}
            >
              <Flag />
              <span>İşaretler</span>
            </button>
            <button
              className="add captionsBtn"
              title="Altyazılar"
              disabled={disabled}
              onClick={() => show('captions')}
            >
              <Captions />
              <span>Altyazılar</span>
            </button>
            <i />
            <button
              className="icon move"
              title="Sola taşı"
              disabled={disabled || index === 0}
              onClick={() => move(index, index - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              className="icon move"
              title="Sağa taşı"
              disabled={disabled || index === ss.length - 1}
              onClick={() => move(index, index + 1)}
            >
              <ChevronRight />
            </button>
            <button
              className="icon"
              title="Oynatma konumundan böl (0,1 sn)"
              disabled={disabled || ss.length >= 40 || tick(offset) < 0.1 || tick(offset) >= s.seconds}
              onClick={() => update(splitScene(ss, index, offset), index + 1)}
            >
              <Scissors />
            </button>
            <button
              className="icon"
              title="Sahneyi çoğalt"
              disabled={disabled || ss.length >= 40}
              onClick={() => insert(true)}
            >
              <Copy />
            </button>
            <button
              className="icon"
              title="Sahneyi sil"
              disabled={disabled || ss.length <= 1}
              onClick={() => show('delete')}
            >
              <Trash2 />
            </button>
            <i />
            <button
              className="add"
              disabled={disabled || ss.length >= 40}
              onClick={() => insert(false)}
            >
              <Plus />
              Sahne ekle
            </button>
          </div>
        </header>
        <div ref={track} className="track">
          {ss.map((item, i) => (
            <button
              key={item.id}
              className={'clip ' + (index === i ? 'current' : '')}
              aria-pressed={i === index}
              disabled={locked}
              draggable={!disabled}
              onDragStart={(e) => {
                drag.current = i
                e.dataTransfer.setData('text/plain', String(i))
              }}
              onDragEnd={() => (drag.current = -1)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                move(drag.current, i)
              }}
              onClick={() => jump(sceneStart(i))}
            >
              <div className="thumb">
                <Art scene={displayScenes[i]} index={i} thumb />
                <span className="badge">{pad(i + 1)}</span>
                <span className="duration">
                  {item.voice && <Mic />}
                  {precise(item.seconds)}
                </span>
              </div>
              <div className="clipTitle">
                <GripVertical />
                <span>{item.title}</span>
              </div>
            </button>
          ))}
        </div>
      </section>
      {dialog === 'demo' && (
        <DemoPanel
          scene={s}
          index={index}
          close={close}
          apply={async (demo, replacing) => {
            const scenes = ss.slice()
            const selected = replacing ? index : index + 1
            if (replacing) scenes[index] = { ...s, demo }
            else
              scenes.splice(selected, 0, {
                id: uid(),
                title: 'Ekran demosu',
                kind: 'text',
                notes: '',
                seconds: Math.max(0.1, tick(demo.duration)),
                demo,
              })
            await commitVoice({ ...p, scenes }).catch(() => {
              throw Error('Demo kaydedilemedi. Tarayıcıda yer açıp yeniden dene.')
            })
            history.push({ project: p, pos })
            seek(duration(scenes.slice(0, selected)))
          }}
        />
      )}
      {dialog === 'captions' && (
        <CaptionPanel
          scene={s}
          extra={settings.extra}
          start={start}
          close={close}
          checkExport={(cues) =>
            checkProject(
              { ...p, scenes: ss.map((scene, i) => (i === index ? { ...scene, cues } : scene)) },
              settings.extra,
            )
          }
          apply={(cues) => patch({ cues })}
        />
      )}
      {dialog === 'style' && (
        <StylePanel
          p={p}
          index={index}
          offset={offset}
          close={close}
          change={(next) => change(next)}
          go={(i) => {
            close()
            jump(sceneStart(i))
          }}
        />
      )}
      {dialog === 'sentence' && (
        <SentencePanel
          projectId={p.id}
          scenes={ss}
          index={index}
          extra={settings.extra}
          close={close}
          rescue={(take) => {
            close()
            rescue(take)
          }}
          editText={(cues) => patch({ cues })}
          apply={async (scenes, at, session) => {
            await commitVoice({ ...p, scenes }, session)
            history.push({ project: p, pos })
            seek(duration(scenes.slice(0, at)))
          }}
        />
      )}
      {dialog === 'yaml' && (
        <Suspense fallback={null}>
          <YamlPanel
            project={p}
            extra={settings.extra}
            model={settings.model}
            close={close}
            apply={(next, names) => {
              if (names.length) blockNames?.(names)
              change(next)
              seek(Math.min(pos, duration(next.scenes)))
            }}
          />
        </Suspense>
      )}
      {dialog === 'diagram' && (
        <DiagramPanel
          scene={{ ...s, look: s.theme ?? p.theme }}
          index={index}
          offset={offset}
          extra={settings.extra}
          close={close}
          apply={(diagram, marks) => patch(marks ? { diagram, marks } : { diagram }, s.id + 'diagram')}
        />
      )}
      {dialog === 'code' && (
        <CodePanel
          scene={s}
          offset={offset}
          vertical={vertical}
          extra={settings.extra}
          close={close}
          seek={(t) => jump(start + t)}
          apply={(code, group) => patch({ code }, group || s.id + 'codeset')}
        />
      )}
      {dialog === 'marks' && (
        <MarkPanel
          scene={s}
          offset={offset}
          close={close}
          seek={(t) => jump(start + t)}
          apply={(marks, group) => patch({ marks }, group || s.id + 'marks')}
        />
      )}
      {dialog === 'plan' && (
        <PlanPanel
          p={p}
          settings={settings}
          close={close}
          rehearse={rehearse}
          change={(next, group) => {
            if (next.scenes !== ss) seek(0)
            change(next, group)
          }}
        />
      )}
      {dialog === 'delete' && (
        <Confirm
          title="Sahneyi sil"
          text="Seçili sahne ve ona ait ses kaydı silinecek."
          action={remove}
          close={close}
        />
      )}
      {dialog === 'removeVoice' && (
        <Confirm
          title="Kaydı sil"
          text="Seçili sahnenin ses kaydı silinecek."
          action={() => patch({ voice: undefined, trim: 0, gain: 1 })}
          close={close}
        />
      )}
      {dialog === 'read' && (
        <Dialog title={s.title} close={close} wide>
          <Prompter text={s.notes} elapsed={rec} wpm={wpm} />
          {rec !== null ? (
            recordControls
          ) : (
            <footer>
              <button className="primary" onClick={close}>
                Bitti
              </button>
            </footer>
          )}
        </Dialog>
      )}
      {dialog === 'notes' && (
        <Dialog title="Konuşma notları" close={close} wide>
          {notes}
          {warn && <p className="warn">Kayıt bekliyor. {warn}</p>}
          <footer>
            <button className="primary" onClick={close}>
              <Check />
              Bitti
            </button>
          </footer>
        </Dialog>
      )}
      {dialog === 'mic' && (
        <MicrophoneDialog
          close={close}
          record={() => (s.voice ? show('replace') : record())}
          upload={() => input.current?.click()}
        />
      )}
      {dialog === 'replace' && (
        <Confirm
          title="Yeniden kaydet"
          text="Yeni kayıt tamamlanınca önceki ses değişecek."
          action={record}
          close={close}
          yes="Kayda başla"
        />
      )}
      {dialog === 'trim' && s.voice && (
        <Dialog title="Ses kaydını düzenle" close={close}>
          <Voice scene={s} apply={patch} close={close} />
          <div className="pair">
            {recordButton}
            <button
              onClick={() => {
                close()
                input.current?.click()
              }}
            >
              <Upload />
              Sesi değiştir
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
function Voice({
  scene,
  apply,
  close,
}: {
  scene: Scene
  apply: (v: Partial<Scene>) => void
  close: () => void
}) {
  const [length, setLength] = useState(0),
    [trim, cut] = useState(scene.trim || 0),
    [gain, volume] = useState(scene.gain ?? 1),
    [seconds, set] = useState(scene.seconds)
  const [playing, play] = useState(false)
  const ctx = useRef<AudioContext | null>(null)
  function stop() {
    ctx.current?.close()
    ctx.current = null
    play(false)
  }
  useEffect(() => {
    decode(scene.voice!)
      .then((b) => setLength(b.duration))
      .catch(() => setLength(-1))
    return stop
  }, [scene.voice])
  async function listen() {
    if (playing) return stop()
    const c = (ctx.current = new AudioContext())
    play(true)
    await playVoices(c, [{ ...scene, trim, gain, seconds }], 0)
    setTimeout(() => {
      if (ctx.current === c) stop()
    }, seconds * 1000)
  }
  return (
    <>
      <h3>
        <Scissors />
        {length < 0 ? 'Ses okunamadı. Kaydı değiştir.' : 'Orijinal süre · ' + length.toFixed(1) + ' sn'}
        <button
          className="icon"
          title="Orijinali indir"
          onClick={() =>
            download(scene.voice!, 'ses.' + (scene.voice!.type.split('/')[1]?.split(';')[0] || 'webm'))
          }
        >
          <Download />
        </button>
      </h3>
      {length > 0 && (
        <Wave
          blob={scene.voice!}
          trim={trim}
          seconds={seconds}
          playing={playing}
          select={(from, to) => {
            stop()
            cut(from)
            set(tick(to - from))
          }}
        />
      )}
      <div className="pair">
        <label>
          Baştan kes (sn)
          <input
            type="number"
            step=".1"
            value={trim}
            min="0"
            max={length}
            onChange={(e) => {
              stop()
              cut(tick(+e.target.value))
            }}
          />
        </label>
        <label>
          Sahne süresi (sn)
          <input
            type="number"
            step="0.1"
            min={0.1}
            max={600}
            value={seconds}
            onChange={(e) => {
              stop()
              set(tick(+e.target.value))
            }}
          />
        </label>
      </div>
      <label>
        Ses düzeyi · %{Math.round(gain * 100)}
        <input
          type="range"
          min="0"
          max="2"
          step=".05"
          value={gain}
          onChange={(e) => {
            stop()
            volume(+e.target.value)
          }}
        />
      </label>
      <p>Dalga biçiminde iki kenarı sürükleyerek kes. Seçim kayıttan uzunsa sonu sessiz kalır.</p>
      <footer>
        <button
          disabled={trim < 0 || trim >= length || seconds < 0.1 || seconds > 600}
          onClick={listen}
        >
          {playing ? <Pause /> : <Play />}Dinle
        </button>
        <button
          className="primary"
          disabled={trim < 0 || trim >= length || seconds < 0.1 || seconds > 600}
          onClick={() => {
            apply({ trim, seconds, gain })
            close()
          }}
        >
          Uygula
        </button>
      </footer>
    </>
  )
}
