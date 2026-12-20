import { demoTime } from './demo'
import { videoInput } from './demo-media'
import { Daily } from './daily'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Plus,
  Download,
  Upload,
  Trash2,
  FolderOpen,
  Check,
  RotateCcw,
  BookOpen,
  ShieldCheck,
  HardDrive,
  TriangleAlert,
  Mic,
  Clock3,
  Layers,
  GraduationCap,
  Pencil,
  Timer,
  FileCode,
} from 'lucide-react'
import {
  type Project,
  type Story,
  clock,
  duration,
  demoName,
  lessons,
  draft,
  makeProject,
  review,
  risk,
  riskAcross,
  checkProject,
  chapters,
  subtitles,
  precise,
  styled,
} from './model'
import { backup, download, restore, downloadYaml } from './storage'
import { makeRenderer } from './render'
import { used, generate, lastUsage } from './generate'
import { encode } from './media'
import { Dialog, Confirm, Select, Art, Consent } from './ui'
import { withHook } from './hook'
import { planFromQuestion, planScenes, roles } from './plan'
import { pilots } from './pilots'
import { meter } from './metrics'
import { MeasurePanel } from './measure'
export type Settings = { extra: string; model: string; budget: number }
type Close = { close: () => void }
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname)
export function SettingsPanel({
  settings,
  apply,
  close,
}: Close & { settings: Settings; apply: (s: Settings) => void }) {
  const [data, set] = useState(settings)
  const metric = lastUsage()
  return (
    <Dialog title="Ayarlar" close={close}>
      <h3>
        <HardDrive /> Yerel depolama
      </h3>
      <p>
        Projeler ve kayıtlar bu tarayıcıda saklanır. Site verilerini temizlemeden önce Projelerim'den
        yedek indir.
      </p>
      <label>
        Ek yasaklı sözcükler
        <textarea
          rows={2}
          placeholder="Özel isimleri virgülle ayır"
          value={data.extra}
          onChange={(e) => set({ ...data, extra: e.target.value })}
        />
      </label>
      <h3>
        Yerel yapay zekâ{' '}
        <small>
          {used()} / {data.budget} token bugün
        </small>
      </h3>
      <p>
        {isLocal
          ? 'İsteğe bağlı Ollama bağlantısı yalnızca bu bilgisayardaki 127.0.0.1:11434 adresini kullanır.'
          : 'Ollama bağlantısı sadece localhost sürümünde kullanılabilir.'}{' '}
        Şablonlar ve düzenleme token harcamaz.
      </p>
      {metric && (
        <p>
          Son istek · {metric.input} giriş + {metric.output} çıkış · {(metric.ms / 1000).toFixed(1)} sn
          · {metric.valid ? 'Geçerli JSON' : 'Geçersiz yanıt'}
        </p>
      )}
      <div className="pair">
        <label>
          Ollama modeli
          <input value={data.model} onChange={(e) => set({ ...data, model: e.target.value })} />
        </label>
        <label>
          Günlük token hedefi
          <input
            type="number"
            min={2000}
            max={100000}
            value={data.budget}
            onChange={(e) => set({ ...data, budget: Number(e.target.value) })}
          />
        </label>
      </div>
      <footer>
        <button onClick={close}>Vazgeç</button>
        <button
          disabled={!data.model.trim() || data.budget < 2000 || data.budget > 100000}
          className="primary"
          onClick={() => {
            apply(data)
            close()
          }}
        >
          Kaydet
        </button>
      </footer>
    </Dialog>
  )
}
export function NewProject({
  last,
  quickStart,
  settings,
  open,
  close,
}: Close & {
  last?: Project
  settings: Settings
  open: (p: Project) => void
  quickStart: (blank: boolean) => void
}) {
  const [name, setName] = useState(''),
    [note, setNote] = useState(''),
    [type, setType] = useState('notes'),
    [topic, setTopic] = useState(demoName),
    [audience, setAudience] = useState(''),
    [pilot, setPilot] = useState(Object.keys(pilots)[0])
  const [brief, compact] = useState(true)
  const [ok, approve] = useState(false),
    [busy, setBusy] = useState(false),
    [error, fail] = useState('')
  const abort = useRef(new AbortController())
  useEffect(() => () => abort.current.abort(), [])
  const title =
    type === 'lesson' ? name.trim() || topic : type === 'pilot' ? name.trim() || pilot : name.trim()
  const text = type === 'notes' || type === 'ai' ? note.trim() : ''
  const warning = riskAcross(
    [title, type === 'question' ? audience : '', ...text.split(/\r?\n/)],
    settings.extra,
  )
  const create = async () => {
    setBusy(true)
    fail('')
    try {
      let story: Story
      if (type === 'pilot') {
        const p = pilots[pilot]()
        if (name.trim()) p.name = name.trim()
        const warning = checkProject(p, settings.extra)
        if (warning) throw Error(warning)
        open(p)
        return
      }
      if (type === 'question') {
        const plan = planFromQuestion(title, audience)
        const p = makeProject(title.slice(0, 64), {
          scenes: [],
          cards: plan.cards.map((c) => ({
            q: title + ' · ' + roles[c.role] + '?',
            a: c.note.slice(0, 1500),
          })),
        })
        p.plan = plan
        p.scenes = planScenes(plan)
        const err = checkProject(p, settings.extra)
        if (err) throw Error(err)
        open(p)
        return
      }
      if (type === 'ai')
        story = await generate(
          title,
          text,
          settings.extra,
          settings.model,
          settings.budget,
          abort.current.signal,
          brief,
        )
      else if (type === 'lesson') story = lessons[topic]
      else if (type === 'blank')
        story = { scenes: [{ kind: 'flow', title: 'Giriş', notes: '', seconds: 12 }], cards: [] }
      else story = draft(title, text)
      const p = makeProject(title, story)
      const err = checkProject(p, settings.extra)
      if (err) throw Error(err)
      if (abort.current.signal.aborted) return
      open(p)
    } catch (e) {
      fail(
        e instanceof TypeError
          ? 'Ollama bağlantısı kurulamadı. Yerel servisi ve model adını kontrol et.'
          : (e as Error).message,
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title="Yeni proje" close={close}>
      <fieldset disabled={busy} className="draftControls">
        {last && (
          <button className="resume" onClick={() => open(last)}>
            <RotateCcw />
            Son projeye dön <span>{last.name}</span>
          </button>
        )}
        <div className="pair">
          <button onClick={() => quickStart(false)}>
            <BookOpen />
            Hazır örnek
          </button>
          <button onClick={() => quickStart(true)}>
            <Plus />
            Boş proje
          </button>
        </div>
        <label>
          Başlangıç yöntemi
          <Select
            label="Başlangıç yöntemi"
            value={type}
            onChange={(t) => {
              setType(t)
              fail('')
              approve(false)
            }}
            options={{
              notes: 'Günlük notlarımdan oluştur',
              question: 'Teknik sorudan sahne planı',
              pilot: 'Pilot ders · ölçüm için',
              lesson: 'Hazır konu seç',
              blank: 'Boş proje',
              ...(isLocal ? { ai: 'Ollama ile taslak oluştur' } : {}),
            }}
          />
        </label>
        {type === 'ai' && (
          <div className="segments">
            <button disabled={busy} aria-pressed={brief} onClick={() => compact(true)}>
              Kısa · 420 token
            </button>
            <button disabled={busy} aria-pressed={!brief} onClick={() => compact(false)}>
              Tam · 850 token
            </button>
          </div>
        )}
        {type === 'lesson' && (
          <label>
            Konu
            <Select
              label="Konu"
              value={topic}
              onChange={(v) => setTopic(v as typeof topic)}
              options={Object.fromEntries(Object.keys(lessons).map((k) => [k, k]))}
            />
          </label>
        )}
        {type === 'pilot' && (
          <label>
            Pilot ders
            <Select
              label="Pilot ders"
              value={pilot}
              onChange={setPilot}
              options={Object.fromEntries(Object.keys(pilots).map((k) => [k, k]))}
            />
          </label>
        )}
        {type === 'question' && (
          <p>
            Soru beş karta ve iki açılışa dönüşür: gözlem, neden, çalışır örnek, bedel ve son karar.
            Model gerekmez.
          </p>
        )}
        <label>
          {type === 'question' ? 'Teknik soru' : 'Proje adı'}
          <input
            maxLength={type === 'question' ? 200 : 64}
            placeholder={
              type === 'lesson'
                ? topic
                : type === 'question'
                  ? 'Bir kez tıkladım, neden iki sipariş oluştu?'
                  : 'Örn. API tasarımında idempotency'
            }
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              approve(false)
            }}
          />
        </label>
        {type === 'question' && (
          <label>
            Hedef izleyici
            <input
              maxLength={120}
              placeholder="Backend geliştiricileri"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
            />
          </label>
        )}
        {(type === 'notes' || type === 'ai') && (
          <>
            <label>
              Genelleştirilmiş notlar
              <textarea
                rows={5}
                maxLength={2500}
                spellCheck={false}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value)
                  approve(false)
                }}
                placeholder={
                  'Sorun | Bir API isteği iki kez gönderilirse ne olur?\nÇözüm | Her işleme benzersiz bir anahtar verelim.'
                }
              />
            </label>
            <p>
              {type === 'notes'
                ? 'Her satır bir sahne ve ilk 10 satır birer çalışma kartı olur. Başlık ile notu | işaretiyle ayırabilirsin. En fazla 40 satır.'
                : 'Sınır yalnızca model çıktısı içindir. Başlık ve notlar yerel Ollama modeline gönderilir. ' +
                  used() +
                  ' / ' +
                  settings.budget +
                  ' token kullanıldı.'}{' '}
              Özel iş notlarını, şirket ve proje adlarını girme.
            </p>
            <Consent checked={ok} onChange={approve}>
              Metnin yalnızca genel teknik bilgiler içerdiğini kontrol ettim.
            </Consent>
          </>
        )}
      </fieldset>
      {(warning || error) && <p className="warn">{warning || error}</p>}
      {error && type === 'ai' && (
        <button
          onClick={() => {
            setType('notes')
            fail('')
          }}
        >
          Notlarımı koru ve şablona geç
        </button>
      )}
      <footer>
        <button onClick={close}>Vazgeç</button>
        <button
          className="primary"
          disabled={
            busy ||
            !!warning ||
            !title ||
            ((type === 'notes' || type === 'ai') && (!ok || !text || text.split(/\n+/).length > 40))
          }
          onClick={create}
        >
          {busy ? 'Hazırlanıyor…' : 'Proje oluştur'}
          <ArrowRight />
        </button>
      </footer>
    </Dialog>
  )
}
export function Projects({
  projects,
  open,
  create,
  remove,
  settings,
}: {
  projects: Project[]
  open: (p: Project) => void
  create: () => void
  remove: (p: Project) => void
  settings: Settings
}) {
  const file = useRef<HTMLInputElement>(null)
  const [deleting, set] = useState<Project | null>(null),
    [error, fail] = useState(''),
    [measuring, measure] = useState(false)
  return (
    <>
      <div className="pageHead">
        <h1>Projelerim</h1>
        <span className="grow" />
        <button onClick={() => measure(true)}>
          <Timer />
          Ölçümler
        </button>
        <button onClick={() => file.current?.click()}>
          <Upload />
          Yedek aç
        </button>
        <button className="primary" onClick={create}>
          <Plus />
          Yeni proje
        </button>
        <input
          hidden
          ref={file}
          type="file"
          accept=".akis,.yaml,.yml"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              const p = await restore(f)
              const err = checkProject(p, settings.extra)
              if (err) {
                fail(err)
                return
              }
              fail('')
              open(p)
            } catch (e) {
              const text = (e as Error).message
              fail(
                /satır/.test(text)
                  ? text
                  : 'Bu yedek okunamadı. Geçerli bir .akis ya da .yaml dosyası seç.',
              )
            }
          }}
        />
      </div>
      {error && <p className="warn">{error}</p>}
      <div className="library">
        {projects.map((p) => (
          <article key={p.id} className="panel">
            <button className="entry" onClick={() => open(p)}>
              <Art scene={{ ...p.scenes[0], look: p.scenes[0].theme ?? p.theme }} index={0} thumb />
              <h2>{p.name}</h2>
            </button>
            <div className="row">
              <small>
                {p.scenes.length} sahne · {clock(duration(p.scenes))} ·{' '}
                {new Date(p.updated).toLocaleDateString('tr')}
              </small>
              <span className="grow" />
              <button
                className="icon"
                title="Yedek indir"
                onClick={() => {
                  const blocked = checkProject(p, settings.extra)
                  if (blocked) {
                    fail(blocked)
                    return
                  }
                  backup(p, settings.extra).catch((e) => fail((e as Error).message))
                }}
              >
                <Download />
              </button>
              <button
                className="icon"
                title="YAML indir"
                onClick={() => {
                  downloadYaml(p, settings.extra).catch((e) => fail((e as Error).message))
                }}
              >
                <FileCode />
              </button>
              <button className="icon" title="Projeyi sil" onClick={() => set(p)}>
                <Trash2 />
              </button>
            </div>
          </article>
        ))}
      </div>
      {!projects.length && (
        <div className="empty">
          <FolderOpen /> İlk projeni oluştur veya yedeğini aç.
        </div>
      )}
      {measuring && <MeasurePanel close={() => measure(false)} />}
      {deleting && (
        <Confirm
          title="Projeyi sil"
          text={deleting.name + ' ve ses kayıtları kalıcı olarak silinecek.'}
          action={() => remove(deleting)}
          close={() => set(null)}
        />
      )}
    </>
  )
}
export function Interview({
  p,
  projects,
  select,
  change,
  settings,
}: {
  settings: Settings
  p: Project
  projects: Project[]
  select: (p: Project) => void
  change: (p: Project) => void
}) {
  const initial = () =>
    Math.max(
      0,
      p.cards.findIndex((c) => c.due <= Date.now()),
    )
  const [i, set] = useState(initial),
    [show, reveal] = useState(false),
    [answer, write] = useState(''),
    [add, toggle] = useState(false),
    [q, setQ] = useState(''),
    [a, setA] = useState('')
  const [editing, edit] = useState(false),
    [deleting, del] = useState(false)
  const card = p.cards[i]
  const warning = risk(q + ' ' + a, settings.extra)
  function editCard(existing: boolean) {
    edit(existing)
    setQ(existing ? card.q : '')
    setA(existing ? card.a : '')
    toggle(true)
  }
  function commit() {
    const next = { q: q.trim(), a: a.trim(), level: 0, due: 0 }
    change({ ...p, cards: editing ? p.cards.map((c, k) => (k === i ? next : c)) : [...p.cards, next] })
    go(editing ? i : p.cards.length)
    toggle(false)
  }
  function removeCard() {
    change({ ...p, cards: p.cards.filter((_, k) => k !== i) })
    go(Math.max(i - 1, 0))
  }
  const go = (j: number) => {
    set(j)
    reveal(false)
    write('')
  }
  function grade(yes: boolean) {
    const cards = p.cards.map((c, k) => (k === i ? review(c, yes) : c))
    change({ ...p, cards })
    const next = cards.findIndex((c, k) => k !== i && c.due <= Date.now())
    go(next < 0 ? (i + 1) % cards.length : next)
  }
  return (
    <div className="practice">
      <div className="pageHead">
        <h1>Mülakat provası</h1>
        <span className="grow" />
        <button onClick={() => editCard(false)} disabled={p.cards.length >= 25}>
          <Plus />
          Kart ekle
        </button>
      </div>
      <Daily projects={projects} change={change} />
      <section className="panel">
        <Select
          label="Çalışma projesi"
          icon={<BookOpen />}
          value={p.id}
          options={Object.fromEntries(projects.map((p) => [p.id, p.name]))}
          onChange={(id) => select(projects.find((p) => p.id === id)!)}
        />
        {card ? (
          <>
            <div className="row">
              <span className="mint">
                <GraduationCap /> Soru {i + 1} / {p.cards.length}
              </span>
              <small>
                {p.cards.filter((c) => c.due <= Date.now()).length} kart bugün ·{' '}
                {card.due > Date.now()
                  ? 'Tekrar ' + new Date(card.due).toLocaleDateString('tr')
                  : 'Tekrar zamanı'}
              </small>
            </div>
            <div className="row">
              <h2>{card.q}</h2>
              <span className="grow" />
              <button title="Kartı düzenle" className="icon" onClick={() => editCard(true)}>
                <Pencil />
              </button>
              <button title="Kartı sil" className="icon" onClick={() => del(true)}>
                <Trash2 />
              </button>
            </div>
            <textarea
              rows={5}
              placeholder="Cevabını sesli anlat veya buraya yaz…"
              value={answer}
              onChange={(e) => write(e.target.value)}
            />
            {show && (
              <div className="answer">
                <b>Örnek cevap / not</b>
                <p>{card.a}</p>
              </div>
            )}
            <footer>
              <button onClick={() => go((i + 1) % p.cards.length)}>Atla</button>
              <span className="grow" />
              {show ? (
                <>
                  <button onClick={() => grade(false)}>
                    <RotateCcw />
                    Tekrar et
                  </button>
                  <button className="primary" onClick={() => grade(true)}>
                    <Check />
                    Biliyorum
                  </button>
                </>
              ) : (
                <button className="primary" onClick={() => reveal(true)}>
                  Cevabı göster
                </button>
              )}
            </footer>
          </>
        ) : (
          <p>Bu projede henüz soru yok. İlk kartı ekleyerek çalışmaya başla.</p>
        )}
      </section>
      {deleting && (
        <Confirm
          title="Kartı sil"
          text="Bu çalışma kartı kalıcı olarak silinecek."
          action={removeCard}
          close={() => del(false)}
        />
      )}
      {add && (
        <Dialog title={editing ? 'Kartı düzenle' : 'Kart ekle'} close={() => toggle(false)}>
          <label>
            Soru
            <input maxLength={500} value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <label>
            Örnek cevap
            <textarea rows={5} maxLength={1500} value={a} onChange={(e) => setA(e.target.value)} />
          </label>
          {warning && <p className="warn">{warning}</p>}
          <footer>
            <button className="primary" disabled={!!warning || !q.trim() || !a.trim()} onClick={commit}>
              {editing ? 'Kaydet' : 'Ekle'}
            </button>
          </footer>
        </Dialog>
      )}
    </div>
  )
}
type Picker = (options: {
  suggestedName: string
  types: { description: string; accept: Record<string, string[]> }[]
}) => Promise<FileSystemFileHandle>
export function ExportPanel({
  project,
  initialVertical,
  close,
  settings,
}: Close & { project: Project; initialVertical: boolean; settings: Settings }) {
  const [vertical, aspect] = useState(initialVertical)
  const [ids, pick] = useState(() => project.scenes.map((s) => s.id))
  const [burn, showText] = useState(true)
  const picker = (window as Window & { showSaveFilePicker?: Picker }).showSaveFilePicker
  const [direct, toDisk] = useState(!!picker && duration(project.scenes) >= 180)
  const scenes = vertical ? project.scenes.filter((s) => ids.includes(s.id)) : project.scenes
  const p = { ...project, scenes, name: project.name + (vertical ? ' - Shorts' : '') }
  const captions = scenes.some((s) => s.cues?.length)
  const outputScenes = styled(project, burn ? scenes : scenes.map((s) => ({ ...s, cues: undefined })))
  // S48: the cold open goes in front of the video and its captions, not the cover.
  const [opens, open] = useState(!!project.hook)
  const choice = opens ? (project.hook ?? true) : false
  const videoScenes = withHook(outputScenes, choice)
  const opening = videoScenes[0]?.hook
  const files = captions ? (
    <div className="pair">
      {['SRT', 'VTT'].map((f) => (
        <button
          key={f}
          onClick={() =>
            download(
              new Blob([subtitles(withHook(scenes, choice), f === 'VTT')], {
                type: 'text/plain;charset=utf-8',
              }),
              p.name + '.' + f.toLowerCase(),
            )
          }
        >
          <Download />
          {f} indir
        </button>
      ))}
    </div>
  ) : null

  const [height, res] = useState('1080'),
    [format, choose] = useState('mp4'),
    [ok, approve] = useState(false)
  const [progress, set] = useState<number | null>(null),
    [err, fail] = useState(''),
    [url, ready] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      controller.current?.abort()
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  async function cover() {
    const canvas = document.createElement('canvas')
    canvas.width = vertical ? 720 : 1280
    canvas.height = vertical ? 1280 : 720
    const first = outputScenes[0]
    const render = makeRenderer(canvas)
    try {
      if (first.demo) {
        const reader = await videoInput(first.demo.video)
        try {
          for await (const frame of reader.frames([demoTime(first.demo, 0)])) {
            if (!frame) throw Error()
            render(first, 0, 0, false, {
              image: frame.canvas,
              width: frame.canvas.width,
              height: frame.canvas.height,
            })
          }
        } finally {
          reader.input.dispose()
        }
      } else render(first, 0, 0)
      canvas.toBlob((b) => {
        if (b) download(b, p.name + '.png')
      })
    } catch {
      fail('Kapak için ilk ekran karesi okunamadı.')
    }
  }
  const count = p.scenes.filter((s) => s.voice).length,
    seconds = duration(videoScenes)
  const warn =
    checkProject(project, settings.extra) ||
    checkProject(p, settings.extra) ||
    (!scenes.length ? 'En az bir sahne seç.' : '') ||
    (vertical && seconds > 180 ? 'Shorts için toplam süreyi 3 dakikaya indir.' : '') ||
    (seconds > 900 ? 'Tek seferde en fazla 15 dakika dışa aktarılabilir.' : '')
  async function run() {
    const abort = (controller.current = new AbortController())
    const begin = performance.now()
    set(0)
    fail('')
    try {
      const file =
        direct && picker
          ? await picker.call(window, {
              suggestedName: p.name + '.' + format,
              types: [{ description: 'Video', accept: { ['video/' + format]: ['.' + format] } }],
            })
          : undefined
      const blob = await encode(
        videoScenes,
        Number(height),
        format === 'mp4',
        abort.signal,
        set,
        vertical,
        file,
      )
      abort.signal.throwIfAborted()
      meter.render(performance.now() - begin)
      ready(URL.createObjectURL(blob))
    } catch (e) {
      if (!abort.signal.aborted && (e as Error).name !== 'AbortError')
        fail(
          (e as Error).name === 'QuotaExceededError'
            ? 'Depolama alanı yetersiz. Boş alanı kontrol et veya daha kısa bir video seç.'
            : (e as Error).message,
        )
    } finally {
      set(null)
    }
  }
  return (
    <Dialog title="Videoyu dışa aktar" close={close} locked={progress !== null}>
      <h3>{p.name}</h3>
      <div className="summary">
        <span>
          <Layers />
          {p.scenes.length} sahne
        </span>
        <span>
          <Clock3 />
          {precise(seconds)}
        </span>
        <span>
          <Mic />
          {count} kayıt
        </span>
      </div>
      {url ? (
        <>
          <video controls src={url} />
          {err && <p className="warn">{err}</p>}
          {direct && <p className="mint">Video seçtiğin dosyaya kaydedildi.</p>}
          {files}
          <div className="pair">
            <button onClick={cover}>
              <Download />
              Kapak görseli
            </button>
            <button
              onClick={() =>
                download(new Blob([chapters(p)], { type: 'text/plain;charset=utf-8' }), p.name + '.txt')
              }
            >
              <Download />
              Bölüm listesi
            </button>
          </div>
          <footer>
            <button onClick={close}>Kapat</button>
            {!direct && (
              <a className="button primary" href={url} download={p.name + '.' + format}>
                <Download />
                Videoyu indir
              </a>
            )}
          </footer>
        </>
      ) : progress !== null ? (
        <>
          <p>Video bu cihazda hazırlanıyor · %{Math.floor(progress * 100)}</p>
          <progress value={progress} max="1" />
          <footer>
            <button onClick={() => controller.current?.abort()}>İptal et</button>
          </footer>
        </>
      ) : (
        <>
          <div className="segments">
            <button
              aria-pressed={!vertical}
              onClick={() => {
                aspect(false)
                approve(false)
              }}
            >
              Yatay · 16:9
            </button>
            <button
              aria-pressed={vertical}
              onClick={() => {
                aspect(true)
                approve(false)
              }}
            >
              Shorts · 9:16
            </button>
          </div>
          {vertical && (
            <div className="shortSelect">
              {scenes[0] && (
                <Art
                  vertical
                  key={scenes[0].id}
                  scene={outputScenes[0]}
                  index={0}
                  t={outputScenes[0].cues?.[0]?.from || 0}
                />
              )}
              <div>
                <button
                  onClick={() => {
                    pick(ids.length ? [] : project.scenes.map((s) => s.id))
                    approve(false)
                  }}
                >
                  {ids.length ? 'Seçimi temizle' : 'Tümünü seç'}
                </button>
                {project.scenes.map((s) => (
                  <Consent
                    key={s.id}
                    checked={ids.includes(s.id)}
                    onChange={(v) => {
                      pick(v ? [...ids, s.id] : ids.filter((k) => k !== s.id))
                      approve(false)
                    }}
                  >
                    {s.title} · {s.seconds} sn
                  </Consent>
                ))}
              </div>
            </div>
          )}
          <div className="pair">
            <label>
              Çözünürlük
              <Select
                label="Çözünürlük"
                value={height}
                onChange={res}
                options={{ 1080: '1080p · Full HD', 720: '720p · HD' }}
              />
            </label>
            <label>
              Biçim
              <Select
                label="Biçim"
                value={format}
                onChange={choose}
                options={{ mp4: 'MP4 · H.264', webm: 'WebM · VP9' }}
              />
            </label>
          </div>
          <p>
            {vertical
              ? height === '1080'
                ? '1080 × 1920'
                : '720 × 1280'
              : height === '1080'
                ? '1920 × 1080'
                : '1280 × 720'}{' '}
            · 30 kare/sn.{' '}
            {count === 0
              ? 'Henüz ses eklemedin. Video sessiz olacak.'
              : count < p.scenes.length
                ? 'Kayıt eklenmeyen sahneler sessiz olacak.'
                : ''}{' '}
            Konuşma notları videoya eklenmez.
          </p>
          {picker && (
            <button className="storageMode" aria-pressed={direct} onClick={() => toDisk(!direct)}>
              <HardDrive />
              Doğrudan diske yaz
              <span className="grow" />
              {direct ? 'Açık' : 'Kapalı'}
            </button>
          )}
          <Consent
            checked={opens}
            onChange={(v) => {
              open(v)
              approve(false)
            }}
          >
            Soğuk açılış
            {opens &&
              (opening
                ? ' · Sahne ' +
                  (project.scenes.findIndex((x) => x.id === scenes[opening.index].id) + 1) +
                  ', ' +
                  opening.from.toLocaleString('tr-TR') +
                  '. saniyeden ' +
                  videoScenes[0].seconds.toLocaleString('tr-TR') +
                  ' sn'
                : ' · çarpıcı bir an bulunamadı')}
          </Consent>
          {captions && (
            <Consent
              checked={burn}
              onChange={(v) => {
                showText(v)
                approve(false)
              }}
            >
              Altyazıları videoda göster
            </Consent>
          )}
          {warn ? (
            <p className="warn">
              <TriangleAlert />
              {warn}
            </p>
          ) : (
            <>
              <h3>
                <ShieldCheck /> Gizlilik kontrolü
              </h3>
              <p>
                Otomatik tarama yalnızca metni kontrol eder. Videoyu izleyip ses kayıtlarını dinle.
                Görüntülerdeki ve konuşmadaki özel bilgileri ayrıca kontrol et.
              </p>
              <Consent checked={ok} onChange={approve}>
                Başlıkları ve varsa kendi ses kayıtlarımı kontrol ettim. Proje adı, kuruma özel bilgi
                veya kişisel veri içermiyor.
              </Consent>
            </>
          )}
          {ok && !warn && files}
          {err && <p className="warn">{err}</p>}
          <footer>
            <button onClick={close}>Vazgeç</button>
            <button className="primary" disabled={!ok || !!warn} onClick={run}>
              Videoyu oluştur
            </button>
          </footer>
        </>
      )}
    </Dialog>
  )
}
