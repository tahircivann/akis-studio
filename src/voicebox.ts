// A client for Voicebox (https://github.com/jamiepine/voicebox), the local voice studio, through
// its OpenAI-compatible API. Only a Voicebox on this computer is used: the narration and the
// cloned voice never leave it.
export const voicebox = 'http://127.0.0.1:17493'
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>
export type Voice = {
  id: string
  name: string
  language?: string
  engine?: string
  kind?: string
  source?: string
}

const local = (url: string) => {
  const u = new URL(url)
  return ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) && u.protocol === 'http:'
}
const guard = (base: string) => {
  if (!local(base)) throw Error('Voicebox adresi bu bilgisayar olmalı (127.0.0.1).')
}
async function call(f: Fetch, url: string, init?: RequestInit) {
  try {
    return await f(url, init)
  } catch {
    throw Error(
      'Voicebox açık değil ya da ' +
        new URL(url).host +
        ' adresinde dinlemiyor. Uygulamayı açıp yeniden dene.',
    )
  }
}
// OpenAI-shaped errors carry a readable message that names the valid choices.
async function failure(res: Response, what: string) {
  let detail = ''
  try {
    const body = await res.json()
    detail = body?.error?.message ?? body?.detail ?? ''
  } catch {}
  return Error(what + ' (' + res.status + ')' + (detail ? ': ' + detail : ''))
}

// Saved profiles (cloned voices) first, then the engines' preset voices.
export async function voices(base = voicebox, f: Fetch = fetch): Promise<Voice[]> {
  guard(base)
  const res = await call(f, base + '/v1/audio/voices')
  if (!res.ok) throw await failure(res, 'Sesler alınamadı')
  const body = await res.json()
  return Array.isArray(body?.data) ? body.data : []
}

// The voice to read with: the one named (by name or id, case ignored), else the only cloned
// profile there is. Returns a reason when it cannot choose.
export function pickVoice(list: Voice[], wanted = ''): Voice | string {
  const own = list.filter((v) => v.source !== 'engine')
  if (wanted) {
    const w = wanted.toLocaleLowerCase('tr')
    const hit = list.find((v) => v.id === wanted || v.name.toLocaleLowerCase('tr') === w)
    return hit ?? 'Voicebox\'ta "' + wanted + '" adlı ses yok. Profiller: ' + names(own)
  }
  if (own.length === 1) return own[0]
  if (!own.length) return "Voicebox'ta ses profili yok. Önce kendi sesinden bir profil oluştur."
  return 'Birden çok profil var; --voice ile birini seç: ' + names(own)
}
const names = (l: Voice[]) =>
  l.map((v) => v.name + (v.language ? ' (' + v.language + ')' : '')).join(', ') || '—'

// A warning when the voice will not read Turkish well.
export function languageNote(v: Voice) {
  const lang = (v.language ?? '').toLowerCase()
  if (!lang || lang === 'tr' || lang.startsWith('tr-') || lang === 'turkish') return null
  return (
    '"' +
    v.name +
    '" profilinin dili ' +
    v.language +
    "; metin Türkçe. Voicebox'ta profilin dilini Türkçe (tr) yap ve Türkçe bilen bir motor seç (ör. Chatterbox Multilingual)."
  )
}

// One sentence in the voice, as WAV.
export async function speak(
  text: string,
  voice: string,
  opts: { model?: string; base?: string; fetch?: Fetch; signal?: AbortSignal } = {},
): Promise<Uint8Array> {
  const base = opts.base ?? voicebox
  guard(base)
  const res = await call(opts.fetch ?? fetch, base + '/v1/audio/speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Voicebox-Client-Id': 'akis-studio' },
    body: JSON.stringify({ model: opts.model || 'tts-1', voice, input: text, response_format: 'wav' }),
    signal: opts.signal,
  })
  if (!res.ok) throw await failure(res, 'Ses üretilemedi')
  return new Uint8Array(await res.arrayBuffer())
}
