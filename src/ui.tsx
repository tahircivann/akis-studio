import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X, ChevronDown, Check } from 'lucide-react'
import { demoTime } from './demo'
import { makeRenderer } from './render'
import { type Scene } from './model'
export function Dialog({
  title,
  children,
  close,
  locked = false,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  locked?: boolean
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) close()
      }}
      onClick={(e) => {
        if (!locked && e.target === ref.current) close()
      }}
    >
      <div className="dialogBody">
        <header>
          <h2>{title}</h2>
          <button className="icon" aria-label="Kapat" onClick={close} disabled={locked}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Art({
  scene,
  index,
  t = 0,
  thumb = false,
  playing = false,
  vertical = false,
}: {
  scene: Scene
  index: number
  t?: number
  thumb?: boolean
  playing?: boolean
  vertical?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const render = useRef<ReturnType<typeof makeRenderer> | null>(null)
  const player = useRef<HTMLVideoElement | null>(null)
  const paintLatest = useRef(() => {})
  const blob = scene.demo?.video
  useEffect(() => {
    if (!blob) return
    const media = document.createElement('video')
    const url = URL.createObjectURL(blob)
    media.muted = true
    media.preload = 'auto'
    const redraw = () => paintLatest.current()
    media.addEventListener('loadeddata', redraw)
    media.addEventListener('seeked', redraw)
    player.current = media
    media.src = url
    return () => {
      player.current = null
      media.removeEventListener('loadeddata', redraw)
      media.removeEventListener('seeked', redraw)
      media.removeAttribute('src')
      media.load()
      URL.revokeObjectURL(url)
    }
  }, [blob])

  useEffect(() => {
    let live = true
    render.current ??= makeRenderer(canvas.current!)
    const paint = () => {
      const media = player.current
      if (!scene.demo || !media || media.readyState < 2) {
        if (!media?.seeking) render.current!(scene, index, t, thumb)
        return
      }
      const sourceTime = demoTime(scene.demo, t)
      const time = Math.min(sourceTime, Math.max(0, scene.demo.duration - 0.02))
      const animate = playing && sourceTime < scene.demo.duration - 0.04
      if (!animate && !media.paused) media.pause()
      if (media.seeking) return
      if (Math.abs(media.currentTime - time) > (animate ? 0.2 : 0.034)) {
        media.currentTime = time
        return
      }
      if (animate && media.paused) void media.play().catch(() => {})
      render.current!(scene, index, t, thumb, {
        image: media,
        width: media.videoWidth,
        height: media.videoHeight,
      })
    }
    paintLatest.current = paint
    paint()
    if (document.fonts.status === 'loading')
      document.fonts.ready.then(() => {
        if (live) paint()
      })
    return () => {
      live = false
    }
  }, [scene, index, t, thumb, playing])
  return (
    <canvas
      aria-label={scene.title}
      ref={canvas}
      width={vertical ? 900 : thumb ? 480 : 1600}
      height={vertical ? 1600 : thumb ? 270 : 900}
    />
  )
}
export function Select({
  value,
  onChange,
  options,
  label,
  icon,
}: {
  value: string
  onChange: (s: string) => void
  options: Record<string, string>
  label: string
  icon?: ReactNode
}) {
  return (
    <span className="select">
      {icon}
      <select
        className={icon ? 'hasIcon' : ''}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {Object.entries(options).map(([v, k]) => (
          <option value={v} key={v}>
            {k}
          </option>
        ))}
      </select>
      <ChevronDown />
    </span>
  )
}
export function Consent({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (yes: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="consent">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  )
}
export function Confirm({
  title,
  text,
  action,
  close,
  yes = 'Sil',
}: {
  title: string
  text: string
  action: () => void
  close: () => void
  yes?: string
}) {
  return (
    <Dialog title={title} close={close}>
      <p>{text}</p>
      <footer>
        <button onClick={close}>Vazgeç</button>
        <button
          className="danger"
          onClick={() => {
            action()
            close()
          }}
        >
          {yes}
        </button>
      </footer>
    </Dialog>
  )
}
export function EditableName({
  name,
  change,
  disabled,
}: {
  disabled: boolean
  name: string
  change: (name: string) => void
}) {
  const [edit, set] = useState(false)
  const [value, write] = useState(name)
  if (!edit)
    return (
      <button
        className="projectTitle"
        disabled={disabled}
        title="Proje adını düzenle"
        onClick={() => {
          write(name)
          set(true)
        }}
      >
        <h1>{name}</h1>
        <ChevronDown />
      </button>
    )
  const finish = () => {
    if (value.trim() && value.trim() !== name) change(value.trim())
    set(false)
  }
  return (
    <form
      className="rename"
      onSubmit={(e) => {
        e.preventDefault()
        finish()
      }}
    >
      <input
        autoFocus
        aria-label="Proje adı"
        maxLength={64}
        value={value}
        onChange={(e) => write(e.target.value)}
        onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === 'Escape') set(false)
        }}
      />
      <button className="icon" aria-label="Onayla">
        <Check />
      </button>
    </form>
  )
}
