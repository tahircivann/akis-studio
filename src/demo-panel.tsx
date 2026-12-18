import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Crosshair, Monitor, Shield, Square, Upload, Video } from 'lucide-react'
import { Art, Consent, Dialog } from './ui'
import {
  clamp,
  maxDemoBytes,
  maxDemoSeconds,
  paintMasked,
  type Demo,
  type Mask,
  type Point,
} from './demo'
import { maskImport, prepareDemo, videoSize } from './demo-media'
import { stopTracks } from './recording'
import { tick, type Scene } from './model'

export function DemoPanel({
  scene,
  index,
  close,
  apply,
}: {
  scene: Scene
  index: number
  close: () => void
  apply: (demo: Demo, replacing: boolean) => Promise<void>
}) {
  const [demo, setDemo] = useState(scene.demo)
  const [prepared, setPrepared] = useState<{ stream?: MediaStream; file?: File }>()
  const [busy, setBusy] = useState(false)
  const [recording, setRecording] = useState(false)
  const [error, fail] = useState('')
  const [mask, setMask] = useState<Mask | null>(null)
  const [ratio, setRatio] = useState(0)
  const [sourceDuration, setSourceDuration] = useState(0)
  const [sourcePosition, setSourcePosition] = useState(0)
  const [position, seek] = useState(0)
  const [focus, chooseFocus] = useState<'from' | 'to'>('from')
  const [picking, setPicking] = useState(false)
  const [reviewed, review] = useState(!!scene.demo)
  const [progress, setProgress] = useState(0)
  const video = useRef<HTMLVideoElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const drag = useRef<Point | null>(null)
  const finish = useRef<() => void>(() => {})
  const life = useRef(new AbortController())
  const work = useRef<AbortController | null>(null)
  const streamRef = useRef<MediaStream | undefined>(undefined)
  const [demoUrl, setDemoUrl] = useState('')
  const supportsShare =
    !!navigator.mediaDevices?.getDisplayMedia &&
    !!HTMLCanvasElement.prototype.captureStream &&
    typeof MediaRecorder !== 'undefined'

  useEffect(
    () => () => {
      life.current.abort()
      work.current?.abort()
      finish.current()
      stopTracks(streamRef.current)
    },
    [],
  )

  useEffect(() => {
    const element = video.current
    if (!element || !prepared) return
    const url = prepared.file ? URL.createObjectURL(prepared.file) : ''
    if (prepared.stream) {
      element.srcObject = prepared.stream
      void element.play().catch(() => {})
    } else element.src = url
    return () => {
      element.pause()
      element.srcObject = null
      element.removeAttribute('src')
      if (url) URL.revokeObjectURL(url)
      stopTracks(prepared.stream)
    }
  }, [prepared])

  useEffect(() => {
    if (!demo) return
    const url = URL.createObjectURL(demo.video)
    setDemoUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [demo?.video])

  function readySource(source: typeof prepared) {
    fail('')
    setRatio(0)
    setSourceDuration(0)
    setSourcePosition(0)
    setMask(null)
    setPrepared(source)
  }

  async function share() {
    fail('')
    setBusy(true)
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 30 } },
        audio: false,
      })
      if (life.current.signal.aborted) return stopTracks(stream)
      streamRef.current = stream
      stream.getAudioTracks().forEach((track) => track.stop())
      const track = stream.getVideoTracks()[0]
      if (!track) {
        stopTracks(stream)
        throw Error('Paylaşımda görüntü kaynağı yok.')
      }
      track.onended = () => {
        finish.current()
        stopTracks(stream)
        setPrepared((current) => (current?.stream === stream ? undefined : current))
      }
      readySource({ stream })
    } catch (e) {
      if (!life.current.signal.aborted)
        fail(
          (e as Error).name === 'NotAllowedError'
            ? 'Ekran paylaşımı iptal edildi. Tekrar bir kaynak seçebilir veya video yükleyebilirsin.'
            : 'Ekran açılamadı. Video dosyası yükleyebilirsin.',
        )
    } finally {
      if (!life.current.signal.aborted) setBusy(false)
    }
  }

  async function receive(blob: Blob) {
    const next = await prepareDemo(blob)
    if (life.current.signal.aborted) return
    setDemo(next)
    seek(0)
    chooseFocus('from')
    review(false)
    setPrepared(undefined)
  }

  async function importVideo() {
    const file = prepared?.file
    if (!file) return
    setBusy(true)
    setProgress(0)
    fail('')
    const controller = (work.current = new AbortController())
    try {
      await receive(await maskImport(file, mask, controller.signal, setProgress))
    } catch (e) {
      if (!controller.signal.aborted) fail((e as Error).message)
    } finally {
      setBusy(false)
      work.current = null
    }
  }

  function record() {
    const source = video.current
    if (!source || !prepared?.stream) return
    const original = prepared.stream
    let output: MediaStream | undefined
    try {
      const width = source.videoWidth
      const height = source.videoHeight
      const canvas = Object.assign(document.createElement('canvas'), videoSize(width, height))
      const context = canvas.getContext('2d', { alpha: false })!
      paintMasked(context, source, mask)
      output = canvas.captureStream(30)
      const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8'].find((type) =>
        MediaRecorder.isTypeSupported(type),
      )
      if (!mimeType) throw Error('Ekran kodlayıcı kullanılamıyor. Video dosyası yükleyebilirsin.')
      const writer = new MediaRecorder(output, { mimeType, videoBitsPerSecond: 3200000 })
      const parts: Blob[] = []
      let size = 0,
        timer = 0,
        timeout = 0,
        invalid = false
      const stop = () => {
        if (writer.state !== 'inactive') writer.stop()
      }
      let frameReader: ReadableStreamDefaultReader<VideoFrame> | undefined
      finish.current = stop
      writer.ondataavailable = ({ data }) => {
        size += data.size
        if (size > maxDemoBytes) {
          invalid = true
          fail('Kayıt 32 MB sınırını geçti. Daha kısa bir kayıt dene.')
          stop()
        } else if (data.size) parts.push(data)
      }
      writer.onerror = () => {
        invalid = true
        fail('Ekran kaydı tamamlanamadı.')
        stop()
      }
      writer.onstop = async () => {
        clearInterval(timer)
        clearTimeout(timeout)
        void frameReader?.cancel().catch(() => {})
        stopTracks(original)
        stopTracks(output)
        finish.current = () => {}
        if (life.current.signal.aborted) return
        setRecording(false)
        setPrepared(undefined)
        if (invalid) return
        setBusy(true)
        try {
          await receive(new Blob(parts, { type: 'video/webm' }))
        } catch (e) {
          fail((e as Error).message)
        } finally {
          setBusy(false)
        }
      }
      const draw = () => {
        if (writer.state !== 'recording') return
        if (source.videoWidth !== width || source.videoHeight !== height || source.readyState < 2) {
          stop()
          return
        }
        paintMasked(context, source, mask)
      }
      async function drawFrames(reader: ReadableStreamDefaultReader<VideoFrame>) {
        try {
          while (writer.state === 'recording') {
            const result = await reader.read()
            if (result.done) break
            const frame = result.value
            try {
              if (
                frame.displayWidth !== width ||
                frame.displayHeight !== height ||
                writer.state !== 'recording'
              )
                break
              paintMasked(context, frame, mask)
            } finally {
              frame.close()
            }
          }
        } catch {
          if (writer.state === 'recording') fail('Ekran akışı kesildi.')
        } finally {
          stop()
        }
      }
      fail('')
      writer.start(500)
      timeout = window.setTimeout(stop, maxDemoSeconds * 1000)
      const Processor = (
        window as Window & {
          MediaStreamTrackProcessor?: new (init: { track: MediaStreamTrack }) => {
            readable: ReadableStream<VideoFrame>
          }
        }
      ).MediaStreamTrackProcessor
      if (Processor) {
        try {
          frameReader = new Processor({ track: original.getVideoTracks()[0] }).readable.getReader()
        } catch {
          /* Older browser builds can still draw the preview video. */
        }
      }
      if (frameReader) void drawFrames(frameReader)
      else timer = window.setInterval(draw, 1000 / 30)
      setRecording(true)
    } catch (e) {
      stopTracks(output)
      stopTracks(original)
      setPrepared(undefined)
      fail((e as Error).message)
    }
  }

  function point(event: PointerEvent<HTMLElement>): Point {
    const bounds = event.currentTarget.getBoundingClientRect()
    return {
      x: clamp((event.clientX - bounds.left) / bounds.width, 0, 1),
      y: clamp((event.clientY - bounds.top) / bounds.height, 0, 1),
    }
  }

  function extendMask(event: PointerEvent<HTMLElement>) {
    if (!drag.current) return
    const a = drag.current
    const b = point(event)
    setMask({
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      width: Math.abs(a.x - b.x),
      height: Math.abs(a.y - b.y),
    })
  }

  function camera(change: Partial<Demo['camera']>) {
    setDemo((current) => current && { ...current, camera: { ...current.camera, ...change } })
  }

  async function insert() {
    if (!demo || !reviewed) return
    setBusy(true)
    try {
      await apply(demo, !!scene.demo)
      close()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const cameraLimit = demo?.duration ?? 0
  return (
    <Dialog wide title="Ekran demosu" close={close} locked={busy || recording}>
      {!prepared && (
        <>
          {!demo && (
            <p>
              Bir sekme veya pencere paylaş ya da video yükle. Anlatımını daha sonra sahnenin mikrofon
              kaydından ekleyebilirsin.
            </p>
          )}
          <div className="demoActions">
            {supportsShare && (
              <button disabled={busy} onClick={share}>
                <Monitor />
                Ekran seç
              </button>
            )}
            <button disabled={busy} onClick={() => fileInput.current?.click()}>
              <Upload />
              Video yükle
            </button>
            <input
              hidden
              ref={fileInput}
              type="file"
              accept="video/mp4,video/webm,.mp4,.webm"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                if (file.size > maxDemoBytes)
                  return fail('En fazla 32 MB boyutunda bir MP4 veya WebM seç.')
                readySource({ file })
              }}
            />
          </div>
        </>
      )}
      {prepared && (
        <>
          <p>
            {recording
              ? 'Ekran kaydı sürüyor. Paylaşımı bitirdiğinde eldeki görüntü hazırlanır.'
              : 'Özel bilgilerin bulunduğu alanın üzerine bir dikdörtgen çiz. Gizlenen alan kayda işlenir. En fazla 60 saniye.'}
          </p>
          <div className="demoSource" style={{ width: ratio ? `min(100%, ${ratio * 43}vh)` : '100%' }}>
            <video
              ref={video}
              muted
              playsInline
              preload="auto"
              onError={() => fail('Video önizlenemedi. MP4 veya WebM seç.')}
              onLoadedData={() => {
                const v = video.current!
                setRatio(v.videoWidth / v.videoHeight)
                if (prepared.file && Number.isFinite(v.duration)) setSourceDuration(v.duration)
              }}
            />
            {ratio > 0 && (
              <div
                className="demoMask"
                aria-hidden="true"
                onPointerDown={(e) => {
                  if (busy || recording) return
                  drag.current = point(e)
                  e.currentTarget.setPointerCapture(e.pointerId)
                  setMask(null)
                }}
                onPointerMove={extendMask}
                onPointerUp={(e) => {
                  extendMask(e)
                  drag.current = null
                }}
                onPointerCancel={() => {
                  drag.current = null
                  setMask(null)
                }}
              >
                {mask && (
                  <i
                    style={{
                      left: mask.x * 100 + '%',
                      top: mask.y * 100 + '%',
                      width: mask.width * 100 + '%',
                      height: mask.height * 100 + '%',
                    }}
                  />
                )}
              </div>
            )}
          </div>
          {prepared.file && sourceDuration > 0 && (
            <label>
              Kaynak görüntüsü · {sourcePosition.toFixed(1)} sn
              <input
                disabled={busy}
                type="range"
                min="0"
                max={sourceDuration}
                step=".1"
                value={sourcePosition}
                onChange={(event) => {
                  const time = +event.target.value
                  setSourcePosition(time)
                  if (video.current) video.current.currentTime = time
                }}
              />
            </label>
          )}
          {recording ? (
            <button className="record" onClick={() => finish.current()}>
              <Square />
              Ekran kaydını bitir
            </button>
          ) : busy ? (
            <>
              <progress aria-label="Video işleniyor" value={progress} />
              <button disabled={!work.current} onClick={() => work.current?.abort()}>
                İptal et
              </button>
            </>
          ) : (
            <div className="demoActions">
              <button
                disabled={!ratio}
                onClick={() => setMask(mask ? null : { x: 0.65, y: 0, width: 0.35, height: 0.27 })}
              >
                <Shield />
                {mask ? 'Maskeyi kaldır' : 'Sağ üstü gizle'}
              </button>
              <button onClick={() => setPrepared(undefined)}>Kaynağı bırak</button>
              <button
                className="primary"
                disabled={!ratio}
                onClick={prepared.stream ? record : importVideo}
              >
                <Video />
                {prepared.stream ? 'Ekran kaydını başlat' : 'Videoyu hazırla'}
              </button>
            </div>
          )}
        </>
      )}
      {demo && !prepared && (
        <>
          <div
            className="demoSource demoFocus"
            style={{ width: ratio ? `min(100%, ${ratio * 43}vh)` : '100%' }}
          >
            <video
              key={demoUrl}
              src={demoUrl || undefined}
              muted
              playsInline
              controls
              preload="auto"
              onLoadedMetadata={(e) =>
                setRatio(e.currentTarget.videoWidth / e.currentTarget.videoHeight)
              }
              onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
            />
            {demo.camera.enabled && (
              <div
                className={'demoMask' + (picking ? ' picking' : '')}
                aria-hidden="true"
                onPointerDown={(event) => {
                  camera({ [focus]: point(event) })
                  setPicking(false)
                }}
              >
                {(['from', 'to'] as const).map((key, i) => (
                  <i
                    key={key}
                    className="demoTarget"
                    style={{
                      left: demo.camera[key].x * 100 + '%',
                      top: demo.camera[key].y * 100 + '%',
                    }}
                  >
                    {i + 1}
                  </i>
                ))}
              </div>
            )}
          </div>
          <Consent checked={demo.camera.enabled} onChange={(enabled) => camera({ enabled })}>
            Yumuşak kamera hareketi
          </Consent>
          {demo.camera.enabled && (
            <>
              <div className="demoActions">
                <button
                  aria-pressed={focus === 'from'}
                  onClick={() => {
                    chooseFocus('from')
                    setPicking(true)
                  }}
                >
                  <Crosshair />
                  Başlangıç odağı
                </button>
                <button
                  aria-pressed={focus === 'to'}
                  onClick={() => {
                    chooseFocus('to')
                    setPicking(true)
                  }}
                >
                  <Crosshair />
                  Bitiş odağı
                </button>
              </div>
              <div className="demoCamera">
                {(['x', 'y'] as const).map((key) => (
                  <label key={key}>
                    {key === 'x' ? 'Yatay odak' : 'Dikey odak'}
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step=".01"
                      value={demo.camera[focus][key]}
                      onChange={(e) =>
                        camera({ [focus]: { ...demo.camera[focus], [key]: +e.target.value } })
                      }
                    />
                  </label>
                ))}
                <label>
                  Başlangıç (sn)
                  <input
                    type="number"
                    step=".1"
                    min="0"
                    max={cameraLimit}
                    value={tick(demo.camera.start)}
                    onChange={(e) =>
                      camera({ start: clamp(+e.target.value, 0, Math.max(0, demo.camera.end - 0.1)) })
                    }
                  />
                </label>
                <label>
                  Bitiş (sn)
                  <input
                    type="number"
                    step=".1"
                    min=".1"
                    max={cameraLimit}
                    value={tick(demo.camera.end)}
                    onChange={(e) =>
                      camera({
                        end: clamp(
                          +e.target.value,
                          Math.min(cameraLimit, demo.camera.start + 0.1),
                          cameraLimit,
                        ),
                      })
                    }
                  />
                </label>
                <label>
                  Yakınlaştırma · {demo.camera.zoom.toFixed(1)}×
                  <input
                    type="range"
                    min="1"
                    max="4"
                    step=".1"
                    value={demo.camera.zoom}
                    onChange={(e) => camera({ zoom: +e.target.value })}
                  />
                </label>
              </div>
              <div className="demoComposition">
                <Art scene={{ ...scene, demo: { ...demo, offset: 0 } }} index={index} t={position} />
              </div>
            </>
          )}
          <Consent checked={reviewed} onChange={review}>
            Görüntüyü izledim ve özel bilgi içermediğini kontrol ettim.
          </Consent>
          <footer>
            <button disabled={busy} onClick={close}>
              Vazgeç
            </button>
            <button className="primary" disabled={busy || !reviewed} onClick={insert}>
              {scene.demo ? 'Demoyu güncelle' : 'Araya ekle'}
            </button>
          </footer>
        </>
      )}
      {error && (
        <p className="warn" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}
