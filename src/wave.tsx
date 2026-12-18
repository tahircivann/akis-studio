import { useEffect, useRef, useState } from 'react'
import { tick } from './model'
import { decode } from './media'

export function Wave({
  blob,
  trim,
  seconds,
  select,
  playing,
}: {
  blob: Blob
  trim: number
  seconds: number
  select: (a: number, b: number) => void
  playing: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [audio, set] = useState<AudioBuffer>()
  const [time, move] = useState(0)
  const handle = useRef<'left' | 'right'>('left')
  useEffect(() => {
    let mounted = true
    decode(blob).then((a) => {
      if (mounted) set(a)
    })
    return () => {
      mounted = false
    }
  }, [blob])
  useEffect(() => {
    if (!playing) {
      move(0)
      return
    }
    const start = performance.now()
    const id = setInterval(() => move((performance.now() - start) / 1000), 40)
    return () => clearInterval(id)
  }, [playing])
  const end = tick(trim + seconds)
  const max = tick(Math.ceil((audio?.duration || 1) * 10) / 10)
  const extent = Math.max(end, max)
  useEffect(() => {
    if (!audio || !canvas.current) return
    const c = canvas.current.getContext('2d')!,
      samples = audio.getChannelData(0)
    c.clearRect(0, 0, 1000, 190)
    const step = Math.max(1, Math.floor(samples.length / 250))
    for (let i = 0; i < 250; i++) {
      let peak = 0
      for (let j = i * step; j < (i + 1) * step; j++) peak = Math.max(peak, Math.abs(samples[j] || 0))
      const height = Math.max(3, Math.min(180, peak * 210))
      c.fillStyle = '#61e8ba'
      c.fillRect(i * 4, 95 - height / 2, 2.7, height)
    }
  }, [audio])
  function drag(e: React.PointerEvent<HTMLDivElement>, start = false) {
    const bar = e.currentTarget,
      rect = bar.getBoundingClientRect()
    const t = tick(Math.max(0, Math.min(extent, ((e.clientX - rect.left) / rect.width) * extent)))
    if (start) {
      bar.setPointerCapture(e.pointerId)
      handle.current = Math.abs(t - trim) < Math.abs(t - end) ? 'left' : 'right'
    }
    if (!bar.hasPointerCapture(e.pointerId)) return
    if (handle.current === 'left')
      select(tick(Math.max(0, end - 600, Math.min(t, end - 0.1, max - 0.1))), end)
    else select(trim, tick(Math.max(trim + 0.1, Math.min(t, trim + 600))))
  }
  return (
    <div>
      <div className="wave" onPointerDown={(e) => drag(e, true)} onPointerMove={(e) => drag(e)}>
        <canvas
          ref={canvas}
          width="1000"
          height="190"
          style={{ width: (100 * (audio?.duration || 0)) / extent + '%' }}
        />
        <div
          className="rangeBox"
          style={{ left: (100 * trim) / extent + '%', width: (100 * seconds) / extent + '%' }}
        />
        {playing && <i style={{ left: (100 * (trim + time)) / extent + '%' }} />}
      </div>
      <div className="row waveLabels">
        <span>{trim.toFixed(1)} sn</span>
        <strong>Seçim · {seconds.toFixed(1)} sn</strong>
        <span>{end.toFixed(1)} sn</span>
      </div>
    </div>
  )
}
