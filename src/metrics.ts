// Local, anonymous production measurements for the pilot comparison. Nothing leaves the browser.
export type Flow = '2.0' | 'yeni'
export type Session = {
  id: string
  topic: string
  flow: Flow
  started: number
  activeMs: number
  clicks: number
  retakes: number
  renderMs: number[]
  manual?: boolean
}
export type Answer = { id: string; topic: string; participant: string; cause: boolean; limit: boolean }
const key = 'akis-metrics',
  answersKey = 'akis-comprehension'
export const idle = 30000

// Active time counts the gaps between inputs, but not pauses longer than the idle limit.
export function addActivity(s: Session, last: number, now: number) {
  const gap = now - last
  return gap > 0 && gap <= idle ? { ...s, activeMs: s.activeMs + gap } : s
}
export const median = (xs: number[]) => {
  if (!xs.length) return null
  const v = xs.slice().sort((a, b) => a - b),
    m = Math.floor(v.length / 2)
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}
export function compare(sessions: Session[], topic?: string) {
  const pick = (flow: Flow) => sessions.filter((s) => s.flow === flow && (!topic || s.topic === topic))
  const stats = (list: Session[]) => ({
    n: list.length,
    active: median(list.map((s) => s.activeMs)),
    clicks: median(list.map((s) => s.clicks)),
    retakes: median(list.map((s) => s.retakes)),
    render: median(list.flatMap((s) => s.renderMs)),
  })
  const old = stats(pick('2.0')),
    now = stats(pick('yeni'))
  const reduction = old.active && now.active !== null ? 1 - now.active / old.active : null
  return { old, now, reduction, target: 0.3, met: reduction !== null && reduction >= 0.3 }
}
// Per topic: at least five people, and at least four of them explain both the cause and the limit.
export function comprehension(answers: Answer[], topic: string) {
  const list = answers.filter((a) => a.topic === topic)
  const both = list.filter((a) => a.cause && a.limit).length
  return {
    n: list.length,
    cause: list.filter((a) => a.cause).length,
    limit: list.filter((a) => a.limit).length,
    both,
    met: list.length >= 5 && both >= 4,
  }
}
const minutes = (ms: number | null) => (ms === null ? '—' : (ms / 60000).toFixed(1) + ' dk')
const value = (n: number | null, unit = '') => (n === null ? '—' : Math.round(n * 10) / 10 + unit)
export function report(sessions: Session[], answers: Answer[], topics: string[]) {
  const rows = topics.map((t) => {
    const c = compare(sessions, t),
      u = comprehension(answers, t)
    return [
      '### ' + t,
      '',
      '| Ölçüm | 2.0 | Yeni akış |',
      '|---|---|---|',
      '| Oturum (n) | ' + c.old.n + ' | ' + c.now.n + ' |',
      '| Medyan aktif düzenleme | ' + minutes(c.old.active) + ' | ' + minutes(c.now.active) + ' |',
      '| Medyan tıklama | ' + value(c.old.clicks) + ' | ' + value(c.now.clicks) + ' |',
      '| Medyan tekrar kayıt | ' + value(c.old.retakes) + ' | ' + value(c.now.retakes) + ' |',
      '| Medyan render | ' +
        value(c.old.render && c.old.render / 1000, ' sn') +
        ' | ' +
        value(c.now.render && c.now.render / 1000, ' sn') +
        ' |',
      '',
      'Aktif düzenleme süresindeki değişim: ' +
        (c.reduction === null ? 'yeterli veri yok' : (c.reduction * 100).toFixed(0) + '% azalma') +
        ' · hedef en az %30' +
        (c.reduction === null ? '' : c.met ? ' · karşılandı' : ' · karşılanmadı'),
      '',
      'Anlama: ' +
        u.n +
        ' kişiden ' +
        u.cause +
        ' kişi nedeni, ' +
        u.limit +
        ' kişi çözümün sınırını, ' +
        u.both +
        ' kişi ikisini birden açıkladı · hedef 5 kişiden en az 4' +
        (u.n < 5 ? ' · örneklem yetersiz' : u.met ? ' · karşılandı' : ' · karşılanmadı'),
      '',
    ].join('\n')
  })
  return [
    '## Pilot ölçümleri',
    '',
    'Katılımcılar anonimdir. Örneklem sayıları her satırda verilmiştir.',
    '',
    ...rows,
  ].join('\n')
}

export const loadSessions = (): Session[] => JSON.parse(localStorage.getItem(key) || '[]')
export const saveSessions = (s: Session[]) => localStorage.setItem(key, JSON.stringify(s))
export const loadAnswers = (): Answer[] => JSON.parse(localStorage.getItem(answersKey) || '[]')
export const saveAnswers = (a: Answer[]) => localStorage.setItem(answersKey, JSON.stringify(a))

// The running session, updated by input events and by the editor and export hooks.
let running: Session | null = null,
  last = 0
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())
function input(click: boolean) {
  if (!running) return
  const now = Date.now()
  running = addActivity(running, last, now)
  if (click) running = { ...running, clicks: running.clicks + 1 }
  last = now
}
const onPointer = () => input(true)
const onKey = () => input(false)
export const meter = {
  get current() {
    return running
  },
  start(topic: string, flow: Flow) {
    running = {
      id: crypto.randomUUID(),
      topic,
      flow,
      started: Date.now(),
      activeMs: 0,
      clicks: 0,
      retakes: 0,
      renderMs: [],
    }
    last = Date.now()
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('keydown', onKey, true)
    notify()
  },
  stop() {
    if (!running) return
    window.removeEventListener('pointerdown', onPointer, true)
    window.removeEventListener('keydown', onKey, true)
    saveSessions([...loadSessions(), running])
    running = null
    notify()
  },
  retake() {
    if (running) running = { ...running, retakes: running.retakes + 1 }
  },
  render(ms: number) {
    if (running) running = { ...running, renderMs: [...running.renderMs, Math.round(ms)] }
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
}
