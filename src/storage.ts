import { demoSchema, maxDemoBytes } from './demo.ts'
import { type Project, checkProject, cueSchema, storySchema, makeProject } from './model.ts'
import { z } from 'zod'
import { planSchema } from './plan.ts'
import { markSchema, type Mark } from './marks.ts'
import { codeSchema } from './code.ts'
import { diagramSchema } from './diagram.ts'
import { themeIds, type ThemeId } from './theme.ts'
import { zipSync, unzipSync, strFromU8, strToU8, type Zippable } from 'fflate'
const database = new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open('akis-studio', 2)
  r.onupgradeneeded = (e) => {
    const db = r.result
    if (e.oldVersion === 0) db.createObjectStore('projects', { keyPath: 'id' })
    db.createObjectStore('sessions', { keyPath: 'id' })
    db.createObjectStore('chunks', { keyPath: ['session', 'index'] })
  }
  r.onblocked = () => reject(new Error('Diğer stüdyo sekmelerini kapatıp yenile.'))
  r.onerror = () => reject(r.error)
  r.onsuccess = () => {
    r.result.onversionchange = () => r.result.close()
    resolve(r.result)
  }
})
async function run<T>(op: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await database
  return new Promise<T>((res, rej) => {
    const tx = db.transaction('projects', 'readwrite')
    const r = op(tx.objectStore('projects'))
    tx.oncomplete = () => res(r.result)
    tx.onabort = () => rej(tx.error)
  })
}
export const all = () => run<Project[]>((s) => s.getAll())
export function save(p: Project, extra: string) {
  if (checkProject(p, extra)) return Promise.reject(new Error('Gizlilik kontrolü gerekli.'))
  return run((s) => s.put(p))
}
export const erase = (id: string) => run((s) => s.delete(id))
export type Session = {
  id: string
  project: string
  scene: string
  started: number
  mime: string
  marks?: Mark[]
  elapsed?: number
}
const range = (id: string) => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER])

async function recordingTx<T>(
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction) => () => T,
  includeProject = false,
) {
  const db = await database
  return new Promise<T>((resolve, reject) => {
    const stores = ['sessions', 'chunks']
    if (includeProject) stores.push('projects')
    const tx = db.transaction(stores, mode)
    tx.onabort = () => reject(tx.error ?? new Error('Kayıt oturumu artık mevcut değil.'))
    try {
      const result = work(tx)
      tx.oncomplete = () => resolve(result())
    } catch (e) {
      tx.abort()
      reject(e)
    }
  })
}
export function appendChunk(session: Session, index: number, data: Blob) {
  return recordingTx('readwrite', (tx) => {
    if (index === 0) tx.objectStore('sessions').add(session)
    else tx.objectStore('sessions').put(session)
    tx.objectStore('chunks').add({ session: session.id, index, data })
    return () => undefined
  })
}
export const sessionLock = (id: string) => 'akis-mic-' + id
export async function interrupted() {
  const sessions = await recordingTx('readonly', (tx) => {
    const req = tx.objectStore('sessions').getAll()
    return () => req.result as Session[]
  })
  const held =
    (await navigator.locks
      ?.query()
      .then((v) => v.held)
      .catch(() => [])) ?? []
  return sessions
    .filter((s) => !held.some((l) => l.name === sessionLock(s.id)))
    .sort((a, b) => a.started - b.started)
}
export function recordedBlob(session: Session) {
  return recordingTx('readonly', (tx) => {
    const req = tx.objectStore('chunks').getAll(range(session.id))
    return () =>
      new Blob(
        req.result.map((row) => row.data),
        { type: session.mime },
      )
  })
}
// Project update and removal of this session must commit or roll back together.
export function finishSession(id: string, next?: { project: Project; extra: string }) {
  if (next && checkProject(next.project, next.extra))
    return Promise.reject(new Error('Gizlilik kontrolü gerekli.'))
  return recordingTx(
    'readwrite',
    (tx) => {
      const sessions = tx.objectStore('sessions')
      const req = sessions.getKey(id)
      req.onsuccess = () => {
        if (!req.result) return tx.abort()
        if (next) tx.objectStore('projects').put(next.project)
        tx.objectStore('chunks').delete(range(id))
        sessions.delete(id)
      }
      return () => undefined
    },
    !!next,
  )
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export async function backup(p: Project, extra: string) {
  if (checkProject(p, extra)) throw Error('Gizlilik kontrolü gerekli.')
  const bytes = p.scenes.reduce(
    (n, scene) => n + (scene.voice?.size ?? 0) + (scene.demo?.video.size ?? 0),
    0,
  )
  if (bytes >= 298e6) throw Error('Yedek 300 MB sınırını aşıyor.')
  const files: Zippable = {}
  for (const [i, s] of p.scenes.entries()) {
    if (s.voice) files[i + '.audio'] = new Uint8Array(await s.voice.arrayBuffer())
    if (s.demo) files[i + '.demo'] = new Uint8Array(await s.demo.video.arrayBuffer())
  }
  files['project.json'] = strToU8(
    JSON.stringify({
      ...p,
      scenes: p.scenes.map((s) => ({
        ...s,
        voice: s.voice?.type,
        demo: s.demo && { ...s.demo, video: undefined },
      })),
    }),
  )
  download(new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>]), p.name + '.akis')
}
const schema = storySchema.extend({
  name: z.string().min(1).max(64),
  scenes: z
    .array(
      storySchema.shape.scenes.element.extend({
        seconds: z.number().min(0.1).max(600).multipleOf(0.1),
        cues: z.array(cueSchema).max(1000).optional(),
        voice: z.string().max(120).optional(),
        demo: demoSchema.optional(),
        trim: z.number().min(0).max(600).optional(),
        gain: z.number().min(0).max(2).optional(),
        part: z.literal('opening').optional(),
        marks: z.array(markSchema).max(500).optional(),
        code: codeSchema.optional(),
        diagram: diagramSchema.optional(),
        sim: z.boolean().optional(),
        theme: z.enum(themeIds as [ThemeId, ...ThemeId[]]).optional(),
      }),
    )
    .min(1)
    .max(40),
  cards: z
    .array(
      storySchema.shape.cards.element.extend({
        due: z.number(),
        misses: z.number().int().nonnegative().optional(),
        level: z.number().int().min(0).max(6),
      }),
    )
    .max(25),
  plan: planSchema.optional(),
  theme: z.enum(themeIds as [ThemeId, ...ThemeId[]]).optional(),
})
export async function restore(file: File) {
  if (file.size > 300e6) throw Error('Dosya 300 MB sınırını aşıyor.')
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) =>
      f.compression === 0 &&
      f.size === f.originalSize &&
      /^(project\.json|\d+\.(?:audio|demo))$/.test(f.name),
  })
  const p = schema.parse(JSON.parse(strFromU8(files['project.json'])))
  const result = makeProject(p.name, p)
  result.cards = p.cards
  result.plan = p.plan
  result.theme = p.theme
  result.scenes.forEach((s, i) => {
    const { voice, trim, gain, part, marks, demo } = p.scenes[i]
    if (demo) {
      const data = files[i + '.demo']
      if (!data?.length || data.length > maxDemoBytes) throw Error('Ekran demosu eksik veya çok büyük.')
      s.demo = { ...demo, video: new Blob([data as Uint8Array<ArrayBuffer>], { type: 'video/webm' }) }
    }
    if (marks?.some((m) => m.t >= s.seconds)) throw Error('İşaret zamanları geçersiz.')
    s.marks = marks
    s.code = p.scenes[i].code
    s.diagram = p.scenes[i].diagram
    s.theme = p.scenes[i].theme
    s.sim = p.scenes[i].sim
    if (part) s.part = part
    const cues = p.scenes[i].cues
    if (cues?.some((c, i) => c.to > s.seconds || (i > 0 && c.from < cues[i - 1].to)))
      throw Error('Altyazı zamanları geçersiz.')
    s.cues = cues
    s.trim = trim
    s.gain = gain
    if (voice !== undefined) {
      const data = files[i + '.audio']
      if (!data) throw Error('Ses dosyası eksik.')
      s.voice = new Blob([data as Uint8Array<ArrayBuffer>], { type: voice })
    }
  })
  return result
}
