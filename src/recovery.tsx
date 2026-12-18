import { useEffect, useState } from 'react'
import { Download, HardDrive, History } from 'lucide-react'
import { decode, prepareVoice } from './media'
import { checkProject, makeProject, precise, type Project } from './model'
import { save, download, finishSession, interrupted, recordedBlob, type Session } from './storage'
import type { Take } from './recording'
import { Dialog } from './ui'

export function Space() {
  const [text, set] = useState('Alan tahmini yok')
  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then(({ usage, quota }) => {
        if (usage === undefined || !quota) return
        const mb = Math.max(0, quota - usage) / 1e6
        set(
          '≈ ' +
            (mb >= 1000
              ? (mb / 1000).toLocaleString('tr', { maximumFractionDigits: 1 }) + ' GB'
              : Math.floor(mb) + ' MB') +
            ' boş',
        )
      })
      .catch(() => {})
  }, [])
  return (
    <small
      className="space"
      title="Tarayıcının bu site için tahmini boş alanı. Gerçek kapasite değişebilir."
    >
      <HardDrive />
      {text}
    </small>
  )
}

export function LocalAudio({ file }: { file: Blob }) {
  const [url, set] = useState('')
  useEffect(() => {
    const src = URL.createObjectURL(file)
    set(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  return url ? <audio controls src={url} preload="metadata" /> : null
}

export function Recovery({
  take,
  extra,
  locked,
  clear,
  open,
}: {
  take: Take | null
  extra: string
  locked: boolean
  clear: () => void
  open: (p: Project) => void
}) {
  const [sessions, set] = useState<Session[]>([])
  const [visible, show] = useState(false)
  const [failed, fail] = useState(false)
  useEffect(() => {
    let cancelled = false
    interrupted()
      .then((list) => {
        if (!cancelled) set(list)
      })
      .catch(() => {
        if (!cancelled) fail(true)
      })
    return () => {
      cancelled = true
    }
  }, [take, visible])
  const session = take?.session ?? sessions[0]
  if (!session)
    return failed ? (
      <p className="warn">
        Kayıt kurtarma alanına erişilemedi. Diğer stüdyo sekmelerini kapatıp sayfayı yenile.
      </p>
    ) : null
  return (
    <>
      <button className="recovery" disabled={locked} onClick={() => show(true)}>
        <History />
        Yarım kalan kaydı incele
      </button>
      {(take || visible) && (
        <Rescue
          key={session.id}
          session={session}
          take={take}
          extra={extra}
          close={() => {
            show(false)
            clear()
          }}
          finished={(p) => {
            set((list) => list.filter((s) => s.id !== session.id))
            clear()
            show(false)
            if (p) open(p)
          }}
        />
      )}
    </>
  )
}
function Rescue({
  session,
  take,
  extra,
  close,
  finished,
}: {
  session: Session
  take: Take | null
  extra: string
  close: () => void
  finished: (p?: Project) => void
}) {
  const [file, setFile] = useState<Blob>()
  const [seconds, time] = useState<number>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  useEffect(() => {
    let active = true
    async function read() {
      const data = take?.file ?? (await recordedBlob(session))
      if (!active || !data.size) throw Error()
      setFile(data)
      const buffer = await decode(data)
      if (active) time(buffer.duration)
    }
    read().catch(() => {
      if (active) fail('Ses bu tarayıcıda çözülemedi. Varsa ham dosyayı indirebilirsin.')
    })
    return () => {
      active = false
    }
  }, [session, take])
  const memoryOnly = take && !take.complete
  async function commit(keep: boolean) {
    if (!keep && !confirm('Bu geçici ses kaydı silinsin mi?')) return
    wait(true)
    try {
      let p: Project | undefined
      if (keep && file) {
        const voice = await prepareVoice(file)
        p = makeProject('Kurtarılan ses · ' + new Date(session.started).toLocaleString('tr'), {
          scenes: [{ title: 'Ses kaydı', notes: '', kind: 'flow', seconds: voice.seconds }],
          cards: [],
        })
        Object.assign(p.scenes[0], voice)
        const warning = checkProject(p, extra)
        if (warning) {
          fail(warning)
          return
        }
      }
      if (!take || take.stored) await finishSession(session.id, p ? { project: p, extra } : undefined)
      else if (p) {
        await save(p, extra)
      }
      finished(p)
    } catch {
      fail('İşlem tamamlanamadı. Sesi indir ve tarayıcı alanını kontrol et.')
    } finally {
      wait(false)
    }
  }
  return (
    <Dialog title="Yarım kalan kayıt" close={close} locked={busy || !!memoryOnly}>
      <p>
        {take?.reason} {new Date(session.started).toLocaleString('tr')} · Önceki sesin korunuyor. Bu
        kaydı ayrı bir projeye alabilirsin.
      </p>
      {memoryOnly && (
        <p className="warn">
          Sesin tamamı geçici depoya yazılamadı. Bu sekmeyi kapatmadan indir veya kurtar.
        </p>
      )}
      {file && <LocalAudio file={file} />}
      {seconds !== undefined && (
        <p className="mint">Oynatılabilir son nokta · {precise(Math.floor(seconds * 10) / 10)}</p>
      )}
      {error && <p className="warn">{error}</p>}
      {file && (
        <button
          onClick={() => download(file, 'kayit.' + (file.type.split('/')[1]?.split(';')[0] || 'webm'))}
        >
          <Download />
          Ham sesi indir
        </button>
      )}
      <footer>
        <button className="danger" disabled={busy} onClick={() => commit(false)}>
          Sil
        </button>
        <button className="primary" disabled={busy || !seconds} onClick={() => commit(true)}>
          Yeni projeye kurtar
        </button>
      </footer>
    </Dialog>
  )
}
