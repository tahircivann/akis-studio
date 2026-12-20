// Test sounds: a mono 16-bit WAV tone with silence around it.
// A mono 16-bit WAV: `pad` seconds of silence, `len` seconds of tone, `pad` of silence.
export function tone(len, pad = 0.2, rate = 24000) {
  const n = Math.round((len + 2 * pad) * rate)
  const pcm = new Int16Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / rate
    if (t >= pad && t < pad + len) pcm[i] = Math.round(Math.sin(2 * Math.PI * 220 * t) * 12000)
  }
  const wav = new Uint8Array(44 + pcm.byteLength)
  const v = new DataView(wav.buffer)
  const put = (at, s) => [...s].forEach((c, i) => (wav[at + i] = c.charCodeAt(0)))
  ;(put(0, 'RIFF'), v.setUint32(4, 36 + pcm.byteLength, true), put(8, 'WAVE'), put(12, 'fmt '))
  ;(v.setUint32(16, 16, true), v.setUint16(20, 1, true), v.setUint16(22, 1, true))
  ;(v.setUint32(24, rate, true), v.setUint32(28, rate * 2, true), v.setUint16(32, 2, true))
  ;(v.setUint16(34, 16, true), put(36, 'data'), v.setUint32(40, pcm.byteLength, true))
  wav.set(new Uint8Array(pcm.buffer), 44)
  return wav
}
