import { clamp, maxDemoBytes, maxDemoSeconds, paintMasked, type Demo, type Mask } from './demo.ts'

export async function videoInput(blob: Blob) {
  const { Input, MP4, WEBM, BlobSource, CanvasSink } = await import('mediabunny')
  const input = new Input({ source: new BlobSource(blob), formats: [MP4, WEBM] })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track || !(await track.canDecode())) throw Error('Video okunamadı. MP4 veya WebM dene.')
    const first = await track.getFirstTimestamp()
    const duration = (await track.computeDuration()) - first
    if (!Number.isFinite(duration) || duration <= 0) throw Error('Videoda oynatılabilir görüntü yok.')
    const width = await track.getDisplayWidth()
    const height = await track.getDisplayHeight()
    const size = videoSize(width, height)
    const sink = new CanvasSink(track, { ...size, fit: 'fill', poolSize: 2 })
    return {
      input,
      duration,
      size,
      frames: (seconds: Iterable<number>) =>
        sink.canvasesAtTimestamps(
          (function* () {
            for (const second of seconds) yield first + clamp(second, 0, Math.max(0, duration - 0.001))
          })(),
        ),
    }
  } catch (error) {
    input.dispose()
    throw error
  }
}

export function videoSize(width: number, height: number) {
  const scale = Math.min(1, 1920 / width, 1080 / height)
  return {
    width: Math.max(2, Math.floor((width * scale) / 2) * 2),
    height: Math.max(2, Math.floor((height * scale) / 2) * 2),
  }
}

// Decodes only the video track. The original blob never leaves the dialog.
export async function maskImport(
  file: Blob,
  mask: Mask | null,
  signal: AbortSignal,
  progress: (fraction: number) => void,
) {
  const { Output, WebMOutputFormat, BufferTarget, CanvasSource, canEncodeVideo } =
    await import('mediabunny')
  const reader = await videoInput(file)
  let output: InstanceType<typeof Output> | undefined
  try {
    if (reader.duration > maxDemoSeconds) throw Error('Ekran demosu en fazla 60 saniye olabilir.')
    const options = { ...reader.size, bitrate: 3000000 }
    const codec = (await canEncodeVideo('vp9', options))
      ? 'vp9'
      : (await canEncodeVideo('vp8', options))
        ? 'vp8'
        : null
    if (!codec)
      throw Error('Bu tarayıcı video içe aktarmayı desteklemiyor. Güncel Chrome veya Edge ile dene.')
    signal.throwIfAborted()
    const canvas = Object.assign(document.createElement('canvas'), reader.size)
    const context = canvas.getContext('2d', { alpha: false })!
    const target = new BufferTarget()
    output = new Output({ target, format: new WebMOutputFormat() })
    const video = new CanvasSource(canvas, { codec, bitrate: options.bitrate, keyFrameInterval: 2 })
    output.addVideoTrack(video, { frameRate: 30 })
    await output.start()
    const count = Math.ceil(reader.duration * 30)
    let i = 0
    const timestamps = Array.from({ length: count }, (_, frame) => frame / 30)
    for await (const frame of reader.frames(timestamps)) {
      signal.throwIfAborted()
      if (!frame) throw Error('Video karesi okunamadı.')
      paintMasked(context, frame.canvas, mask)
      await video.add(i / 30, 1 / 30)
      if (++i % 15 === 0) progress(i / count)
    }
    await output.finalize()
    signal.throwIfAborted()
    return new Blob([target.buffer!], { type: 'video/webm' })
  } catch (error) {
    await output?.cancel().catch(() => {})
    throw error
  } finally {
    reader.input.dispose()
  }
}

export async function prepareDemo(video: Blob): Promise<Demo> {
  if (video.size > maxDemoBytes) throw Error('Hazırlanan demo 32 MB sınırını aşıyor.')
  const reader = await videoInput(video)
  try {
    if (reader.duration > maxDemoSeconds + 1) throw Error('Ekran demosu en fazla 60 saniye olabilir.')
    return {
      video,
      duration: reader.duration,
      offset: 0,
      camera: {
        enabled: false,
        from: { x: 0.5, y: 0.5 },
        to: { x: 0.5, y: 0.5 },
        start: 0,
        end: reader.duration,
        zoom: 2,
      },
    }
  } finally {
    reader.input.dispose()
  }
}
