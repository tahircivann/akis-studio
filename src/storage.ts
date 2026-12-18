import { projectSchema, assemble } from './projectschema.ts'
import type { YamlIssue } from './yaml.ts'
import { type Project, checkProject } from './model.ts'
import { type Mark } from './marks.ts'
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
  // The project as readable YAML, with each recording next to it under the name it uses.
  // The YAML code loads only when a backup is made or opened.
  const { toYaml } = await import('./yaml.ts')
  const { text, media } = toYaml(p)
  const files: Zippable = { 'project.yaml': strToU8(text) }
  for (const [name, blob] of media) files[name] = new Uint8Array(await blob.arrayBuffer())
  download(new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>]), p.name + '.akis')
}
// Download the YAML alone; recordings stay in the studio and are found again by name.
export async function downloadYaml(p: Project, extra: string) {
  if (checkProject(p, extra)) throw Error('Gizlilik kontrolü gerekli.')
  const { toYaml } = await import('./yaml.ts')
  download(new Blob([toYaml(p).text], { type: 'text/yaml' }), p.name + '.yaml')
}
const yamlError = (issues: YamlIssue[]) =>
  issues
    .slice(0, 3)
    .map((i) => i.line + '. satır · ' + i.text)
    .join('\n')
export async function restore(file: File): Promise<Project> {
  if (file.size > 300e6) throw Error('Dosya 300 MB sınırını aşıyor.')
  const { fromYaml, mimeOf } = await import('./yaml.ts')
  // A plain YAML file opens without its recordings.
  if (/\.ya?ml$/i.test(file.name)) {
    const r = fromYaml(await file.text())
    if (!r.ok) throw Error(yamlError(r.issues))
    return r.project
  }
  // Stored or deflated entries, so a backup that was unpacked, edited and packed again opens too.
  let total = 0
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => {
      const ok =
        (f.compression === 0 || f.compression === 8) &&
        f.originalSize <= 300e6 - total &&
        /^(project\.(?:json|yaml)|\d+\.(?:audio|demo)|(?:ses|demo)-\d+\.[a-z0-9]+)$/.test(f.name)
      if (ok) total += f.originalSize
      return ok
    },
  })
  const blob = (d?: Uint8Array) => d && new Blob([d as Uint8Array<ArrayBuffer>])
  if (files['project.yaml']) {
    const media = new Map<string, Blob>()
    for (const [name, data] of Object.entries(files))
      if (name !== 'project.yaml')
        media.set(
          name,
          new Blob([data as Uint8Array<ArrayBuffer>], {
            type: name.startsWith('demo-') ? 'video/webm' : mimeOf(name),
          }),
        )
    const r = fromYaml(strFromU8(files['project.yaml']), media, { strict: true })
    if (!r.ok) throw Error(yamlError(r.issues))
    return r.project
  }
  // Backups made before YAML.
  const p = projectSchema.parse(JSON.parse(strFromU8(files['project.json'])))
  return assemble(p, (i, kind) => blob(files[i + '.' + kind]))
}
