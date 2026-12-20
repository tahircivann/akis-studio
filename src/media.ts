import { demoTime } from './demo.ts'
import { videoInput } from './demo-media.ts'
import { type Scene, at, duration } from './model.ts'
import { makeRenderer } from './render.ts'
import { activeTicks } from './coverage.ts'
import { alignText, speechSpans } from './script.ts'
import { basisOf, lockToSpeech } from './voice.ts'
import type { Mark } from './marks.ts'
import { shownIndex } from './hook.ts'
import { type SfxCue, type VoiceTrack, mixSfx, sfxCues, sfxGain, sfxLength, sfxSound } from './sfx.ts'
const buffers = new Map<Blob, Promise<AudioBuffer>>()
export function decode(blob: Blob) {
  if (!buffers.has(blob)) {
    if (buffers.size >= 2) buffers.delete(buffers.keys().next().value!)
    buffers.set(
      blob,
      blob.arrayBuffer().then((data) => new OfflineAudioContext(1, 1, 48000).decodeAudioData(data)),
    )
  }
  return buffers.get(blob)!
}
// Captions from a scene's narration, timed to the speech in its recording when it has one.
// Only the audio's loudness is used, on this device.
export const narrationCues = async (s: Scene) => (await narrationTiming(s)).cues
// Captions and where each sentence starts (S45).
export async function narrationTiming(s: Scene) {
  if (!s.notes.trim()) return { cues: [], starts: [] }
  if (!s.voice) return alignText(s.notes, s.seconds)
  const audio = await decode(s.voice)
  const from = Math.round((s.trim || 0) * audio.sampleRate)
  const pcm = audio.getChannelData(0).subarray(from, from + Math.round(s.seconds * audio.sampleRate))
  return alignText(s.notes, s.seconds, speechSpans(activeTicks(pcm, audio.sampleRate)))
}
// S45: the scene with a new recording, its captions from the narration and its animations moved
// with their sentences. Marks pressed live while recording are already in place and stay.
export async function withRecording(
  s: Scene,
  voice: Partial<Scene> & { seconds: number },
  live?: Mark[],
) {
  const recorded = { ...s, ...voice }
  const now = await narrationTiming(recorded).catch(() => ({ cues: [], starts: [] }))
  if (live)
    return {
      ...recorded,
      cues: now.cues,
      marks: live,
      said: now.starts.length ? now.starts : undefined,
    }
  // Animations timed to an older recording that never stored its sentence starts: find them.
  const basis =
    s.said || !s.voice ? basisOf(s) : ((await narrationTiming(s).catch(() => null))?.starts ?? null)
  return { ...recorded, cues: now.cues, ...lockToSpeech(s, now.starts, voice.seconds, basis) }
}
export async function prepareVoice(file: Blob) {
  if (file.size > 80e6) throw Error('Bir ses kaydı en fazla 80 MB olabilir.')
  const b = await decode(file)
  if (b.duration > 600) throw Error('Bir sahne en fazla 10 dakika olabilir.')
  return { voice: file, trim: 0, gain: 1, seconds: Math.ceil(b.duration) || 1 }
}
function connect(ctx: BaseAudioContext, s: Scene, b: AudioBuffer, when: number, offset = 0) {
  const src = ctx.createBufferSource(),
    gain = ctx.createGain()
  gain.gain.value = s.gain ?? 1
  src.buffer = b
  src.connect(gain)
  gain.connect(ctx.destination)
  const skip = (s.trim || 0) + offset
  if (skip < b.duration && offset < s.seconds) src.start(when, skip, s.seconds - offset)
}
const sceneCues = new WeakMap<Scene, SfxCue[]>()
// The scene's effects, when the project has them turned on.
export function effects(s: Scene): SfxCue[] {
  if (!s.fx) return []
  if (!sceneCues.has(s)) sceneCues.set(s, sfxCues(s))
  return sceneCues.get(s)!
}
const track = (s: Scene, b: AudioBuffer | null): VoiceTrack | null =>
  b && {
    pcm: b.getChannelData(0),
    rate: b.sampleRate,
    // A cold open's trim starts at its moment; effects are timed in its source scene.
    from: Math.round(((s.trim || 0) - (s.hook?.from ?? 0)) * b.sampleRate),
    gain: s.gain ?? 1,
  }
// Each effect is its own short source in the preview, at the gain the export gives it.
function playEffects(ctx: AudioContext, s: Scene, b: AudioBuffer | null, when: number, offset: number) {
  const voice = track(s, b)
  for (const c of effects(s)) {
    const len = sfxLength[c.kind]
    if (c.t + len <= offset) continue
    const pcm = sfxSound(c.kind, 48000, c.v)
    const buf = ctx.createBuffer(1, pcm.length, 48000)
    buf.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0)
    const src = ctx.createBufferSource(),
      gain = ctx.createGain()
    gain.gain.value = sfxGain(c, s.fx!, voice)
    src.buffer = buf
    src.connect(gain)
    gain.connect(ctx.destination)
    src.start(when + Math.max(0, c.t - offset), Math.max(0, offset - c.t))
  }
}
export async function playVoices(ctx: AudioContext, scenes: Scene[], from: number) {
  let until = 0
  const buffers = await Promise.all(
    scenes.map((s) => {
      until += s.seconds
      return s.voice && until > from ? decode(s.voice) : null
    }),
  )
  let start = 0
  const epoch = ctx.currentTime
  scenes.forEach((s, i) => {
    if (buffers[i])
      connect(ctx, s, buffers[i], epoch + Math.max(0, start - from), Math.max(0, from - start))
    if (start + s.seconds > from)
      playEffects(ctx, s, buffers[i], epoch + Math.max(0, start - from), Math.max(0, from - start))
    start += s.seconds
  })
  return epoch
}
let aac = false
export async function encode(
  scenes: Scene[],
  height: number,
  mp4: boolean,
  signal: AbortSignal,
  progress: (value: number) => void,
  portrait = false,
  file?: FileSystemFileHandle,
) {
  const {
    Output,
    BufferTarget,
    StreamTarget,
    Mp4OutputFormat,
    WebMOutputFormat,
    CanvasSource,
    AudioBufferSource,
    canEncodeVideo,
    canEncodeAudio,
  } = await import('mediabunny')
  const canvas = document.createElement('canvas')
  const width = portrait ? height : (height * 16) / 9
  if (portrait) height = (height * 16) / 9
  canvas.width = width
  canvas.height = height
  const fps = 30,
    total = duration(scenes),
    bitrate = Math.min(width, height) === 1080 ? 6500000 : 3600000
  const codec = mp4 ? 'avc' : 'vp9'
  if (!(await canEncodeVideo(codec, { width, height, bitrate })))
    throw Error(
      mp4
        ? 'H.264 kodlayıcı kullanılamıyor. WebM seç veya güncel Chrome ile dene.'
        : 'VP9 desteği bulunamadı. Güncel Chrome ile dene.',
    )
  const audio = scenes.some((s) => s.voice || effects(s).length)
  if (
    audio &&
    mp4 &&
    !aac &&
    !(await canEncodeAudio('aac', { numberOfChannels: 1, sampleRate: 48000, bitrate: 128000 }))
  ) {
    const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
    registerAacEncoder()
    aac = true
  }
  signal.throwIfAborted()
  const stream = await file?.createWritable()
  const target = stream
    ? new StreamTarget(new WritableStream({ write: (chunk) => stream.write(chunk) }), {
        chunked: true,
        chunkSize: 2 * 1024 * 1024,
      })
    : new BufferTarget()
  const out = new Output({
    format: mp4 ? new Mp4OutputFormat({ fastStart: false }) : new WebMOutputFormat(),
    target,
  })
  let reader: Awaited<ReturnType<typeof videoInput>> | undefined
  let frames: ReturnType<NonNullable<typeof reader>['frames']> | undefined
  let sceneIndex = -1
  try {
    const video = new CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2 })
    out.addVideoTrack(video, { frameRate: fps })
    const sound = audio ? new AudioBufferSource({ codec: mp4 ? 'aac' : 'opus', bitrate: 128000 }) : null
    if (sound) out.addAudioTrack(sound)
    await document.fonts.ready
    const render = makeRenderer(canvas)
    await out.start()
    let nextAudioFrame = 0
    for (let f = 0; f < Math.round(fps * total); f++) {
      signal.throwIfAborted()
      const { index, offset } = at(scenes, f / fps),
        s = scenes[index]
      // A tenth of a second is exactly 3 frames and 4800 samples.
      // Keep at most five seconds of mixed PCM ahead of the video.
      if (sound && f === nextAudioFrame) {
        const frames = Math.min(fps * 5, Math.round((s.seconds - offset) * fps))
        const ctx = new OfflineAudioContext(1, frames * 1600, 48000)
        const voice = s.voice ? await decode(s.voice) : null
        if (voice) connect(ctx, s, voice, 0, offset)
        const fx = effects(s)
        if (fx.length) {
          const pcm = mixSfx(
            new Float32Array(frames * 1600),
            offset + (s.hook?.from ?? 0),
            48000,
            fx,
            s.fx!,
            track(s, voice),
          )
          const buf = ctx.createBuffer(1, pcm.length, 48000)
          buf.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0)
          const src = ctx.createBufferSource()
          src.buffer = buf
          src.connect(ctx.destination)
          src.start(0)
        }
        await sound.add(await ctx.startRendering())
        nextAudioFrame += frames
      }
      if (sceneIndex !== index) {
        await frames?.return()
        reader?.input.dispose()
        reader = undefined
        frames = undefined
        sceneIndex = index
        if (s.demo) {
          const demo = s.demo
          reader = await videoInput(demo.video)
          const firstOffset = offset
          frames = reader.frames(
            (function* () {
              for (let i = 0; i < Math.round((s.seconds - firstOffset) * fps); i++)
                yield demoTime(demo, firstOffset + i / fps)
            })(),
          )
        }
      }
      const frame = frames ? (await frames.next()).value : undefined
      if (s.demo && !frame) throw Error('Ekran demosu okunamadı.')
      render(
        s,
        shownIndex(scenes, index),
        offset,
        false,
        frame
          ? { image: frame.canvas, width: frame.canvas.width, height: frame.canvas.height }
          : undefined,
      )
      await video.add(f / fps, 1 / fps)
      if (f % 15 === 0) {
        progress(f / (fps * total))
        await new Promise((r) => setTimeout(r, 0))
      }
    }
    await out.finalize()
    signal.throwIfAborted()
    if (stream && file) {
      await stream.close()
      return file.getFile()
    }
    return new Blob([(target as InstanceType<typeof BufferTarget>).buffer!], {
      type: mp4 ? 'video/mp4' : 'video/webm',
    })
  } catch (e) {
    await out.cancel().catch(() => {})
    await stream?.abort().catch(() => {})
    throw e
  } finally {
    try {
      await frames?.return()
    } finally {
      reader?.input.dispose()
    }
  }
}
