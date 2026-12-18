import { useState, useEffect, useRef } from 'react'
import { Mic, Radio, Square } from 'lucide-react'
import { stopTracks } from './recording'
import { LocalAudio } from './recovery'
import { Dialog } from './ui'

const deviceKey = 'akis-input-device'
export function microphone(id = localStorage.getItem(deviceKey) || '') {
  return navigator.mediaDevices.getUserMedia({
    audio: id ? { deviceId: { exact: id } } : true,
    video: false,
  })
}

export function Meter({ stream, paused = false }: { stream: MediaStream; paused?: boolean }) {
  const [level, setLevel] = useState<number | null>(null)
  useEffect(() => {
    if (paused || !window.AudioContext) return
    const context = new AudioContext()
    const analyser = context.createAnalyser()
    analyser.fftSize = 4096
    context.createMediaStreamSource(stream).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    let lastLoud = 0
    const timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(samples)
      let peak = 0
      for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
      const db = Math.max(-60, 20 * Math.log10(peak))
      if (db >= -0.5) lastLoud = Date.now()
      setLevel(Date.now() - lastLoud < 650 ? 0 : Math.round(db))
    }, 80)
    return () => {
      clearInterval(timer)
      void context.close()
    }
  }, [stream, paused])
  const label = paused
    ? 'Duraklatıldı'
    : level === null
      ? 'Seviye bekleniyor'
      : level === 0
        ? 'Taşma riski'
        : level <= -50
          ? 'Sessiz'
          : level < -28
            ? 'Düşük'
            : 'Ses var'
  return (
    <div className="micMeter">
      <div>
        <span>{stream.getAudioTracks()[0]?.label || 'Varsayılan mikrofon'}</span>
        <b className={!paused && level === 0 ? 'danger' : ''}>
          {label}
          {level !== null && !paused ? ' · ' + level + ' dBFS' : ''}
        </b>
      </div>
      <div
        role="meter"
        aria-label="Mikrofon seviyesi"
        aria-valuemin={-60}
        aria-valuemax={0}
        aria-valuenow={paused ? -60 : (level ?? -60)}
        aria-valuetext={label}
      >
        <i style={{ width: paused ? '100%' : (-(level ?? -60) * 100) / 60 + '%' }} />
      </div>
    </div>
  )
}

export function MicrophoneDialog({
  close,
  record,
  upload,
}: {
  close: () => void
  record: () => void
  upload: () => void
}) {
  const [id, choose] = useState(localStorage.getItem(deviceKey) || '')
  const [devices, list] = useState<MediaDeviceInfo[]>([])
  const [stream, setStream] = useState<MediaStream>()
  const [trial, listen] = useState<Blob>()
  const [seconds, count] = useState(0)
  const [error, fail] = useState('')
  const [attempt, retry] = useState(0)
  const trialRecorder = useRef<MediaRecorder | null>(null)
  useEffect(() => {
    let active = true
    let current: MediaStream | undefined
    const devices = navigator.mediaDevices
    async function refresh() {
      const items = await devices?.enumerateDevices().catch(() => [])
      if (active)
        list(
          items?.filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default') ?? [],
        )
    }
    function release() {
      const rec = trialRecorder.current
      trialRecorder.current = null
      if (rec && rec.state !== 'inactive') rec.stop()
      stopTracks(current)
    }
    function problem() {
      if (!active) return
      release()
      setStream(undefined)
      count(0)
      fail('Mikrofon kullanılamıyor. Site iznini kontrol et veya başka bir giriş seç.')
    }
    async function setup() {
      fail('')
      setStream(undefined)
      listen(undefined)
      try {
        current = await microphone(id)
        if (!active) return stopTracks(current)
        current.getAudioTracks()[0].onended = problem
        setStream(current)
      } catch {
        problem()
      }
      void refresh()
    }
    void setup()
    devices?.addEventListener('devicechange', refresh)
    return () => {
      active = false
      devices?.removeEventListener('devicechange', refresh)
      release()
    }
  }, [id, attempt])
  useEffect(() => {
    if (!seconds) return
    const timer = setTimeout(() => {
      if (seconds === 1) {
        const rec = trialRecorder.current
        if (rec && rec.state !== 'inactive') rec.stop()
      } else count(seconds - 1)
    }, 1000)
    return () => clearTimeout(timer)
  }, [seconds])
  function test() {
    if (!stream) return
    try {
      const rec = new MediaRecorder(stream)
      const parts: Blob[] = []
      trialRecorder.current = rec
      rec.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data)
      }
      rec.onstop = () => {
        if (rec !== trialRecorder.current) return
        trialRecorder.current = null
        count(0)
        stopTracks(stream)
        setStream(undefined)
        if (parts.length) listen(new Blob(parts, { type: rec.mimeType }))
        else fail('Prova sesi alınamadı.')
      }
      rec.onerror = () => fail('Prova tamamlanamadı.')
      rec.start()
      count(5)
    } catch {
      fail('Ses kaydı desteklenmiyor. Ses dosyası yükleyebilirsin.')
    }
  }
  function apply(start: boolean) {
    localStorage.setItem(deviceKey, id)
    stopTracks(stream)
    close()
    if (start) record()
  }
  return (
    <Dialog title="Mikrofon provası" close={close}>
      <label>
        Mikrofon
        <select value={id} disabled={!!seconds} onChange={(e) => choose(e.target.value)}>
          <option value="">Sistem varsayılanı</option>
          {id && !devices.some((d) => d.deviceId === id) && <option value={id}>Seçili cihaz</option>}
          {devices.map((d, i) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || 'Mikrofon ' + (i + 1)}
            </option>
          ))}
        </select>
      </label>
      {stream && <Meter stream={stream} />}
      {error && (
        <p className="warn" role="alert">
          {error}
        </p>
      )}
      <p>
        Normal sesinle birkaç cümle söyle. Taşma uyarısı görürsen giriş seviyesini düşür veya
        mikrofondan uzaklaş. Prova projeye eklenmez.
      </p>
      {trial && <LocalAudio file={trial} />}
      {seconds ? (
        <button className="record" onClick={close}>
          <Square />
          Provayı iptal et · {seconds} sn
        </button>
      ) : stream ? (
        <button onClick={test}>
          <Radio />5 saniye prova yap
        </button>
      ) : (
        <button onClick={() => retry((v) => v + 1)}>
          {trial ? 'Tekrar prova yap' : 'Yeniden dene'}
        </button>
      )}
      <footer>
        {error ? (
          <button
            onClick={() => {
              close()
              upload()
            }}
          >
            Ses yükle
          </button>
        ) : (
          <button disabled={!!seconds || (!stream && !trial)} onClick={() => apply(false)}>
            Seçimi kaydet
          </button>
        )}
        <button
          className="primary"
          disabled={!!seconds || !!error || (!stream && !trial)}
          onClick={() => apply(true)}
        >
          <Mic />
          Kayda geç
        </button>
      </footer>
    </Dialog>
  )
}
