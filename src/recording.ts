import type { Mark } from './marks'
import { uid } from './model'
import { appendChunk, sessionLock, type Session } from './storage'

export type Take = {
  session: Session
  file: Blob
  stored: boolean
  complete: boolean
  reason: string
}

export const stopTracks = (stream?: MediaStream) => stream?.getTracks().forEach((t) => t.stop())

// Silence still occupies time in a recording. Missing encoded audio must
// never silently replace an existing take. Leave room for codec buffering.
export function shortfall(session: Session, duration: number) {
  const gap = (session.elapsed ?? 0) - duration
  return gap > 1
    ? 'Ses, kayıt süresinden yaklaşık ' +
        gap.toFixed(1).replace('.', ',') +
        ' sn kısa. Eksik bölümleri dinleyerek kontrol et.'
    : ''
}

// Only the ordered prefix is durable. Keep an in-memory copy for an immediate
// download if a write fails. A forced tab close also releases the Web Lock.
export function capture(
  recorder: MediaRecorder,
  project: string,
  scene: string,
  done: (take: Take) => Promise<void>,
  start: () => void,
  marks?: () => Mark[],
) {
  const session: Session = { id: uid(), project, scene, started: Date.now(), mime: recorder.mimeType }
  const chunks: Blob[] = []
  let epoch = 0,
    pausedAt = 0
  recorder.onpause = () => {
    pausedAt = performance.now()
  }
  recorder.onresume = () => {
    if (pausedAt) epoch += performance.now() - pausedAt
    pausedAt = 0
  }
  let reason = '',
    stored = 0,
    pending = Promise.resolve()
  const interrupt = (message: string) => {
    reason ||= message
    if (recorder.state !== 'inactive') recorder.stop()
  }
  recorder.stream.getAudioTracks()[0].onended = () => interrupt('Mikrofon bağlantısı kesildi.')
  recorder.onerror = () => interrupt('Kayıt cihazı durdu.')
  recorder.ondataavailable = ({ data }) => {
    if (!data.size) return
    const index = chunks.push(data) - 1
    if (!index) session.mime = data.type || recorder.mimeType
    // Snapshot cues with the corresponding audio chunk. Never store titles or notes here.
    if (marks) session.marks = marks().slice()
    session.elapsed = ((pausedAt || performance.now()) - epoch) / 1000
    const snapshot = { ...session }
    pending = pending
      .then(async () => {
        if (index !== stored) return
        await appendChunk(snapshot, index, data)
        stored++
      })
      .catch(() => interrupt('Geçici kayıt yazılamadı. Tarayıcıda yer açıp tekrar dene.'))
  }
  const run = () =>
    new Promise<void>((resolve, reject) => {
      recorder.onstop = async () => {
        stopTracks(recorder.stream)
        await pending
        try {
          await done({
            session,
            file: new Blob(chunks, { type: session.mime }),
            stored: stored > 0,
            complete: stored === chunks.length,
            reason,
          })
        } finally {
          resolve()
        }
      }
      try {
        epoch = performance.now()
        recorder.start(500)
        start()
      } catch (e) {
        reject(e)
      }
    })
  return navigator.locks ? navigator.locks.request(sessionLock(session.id), run) : run()
}
