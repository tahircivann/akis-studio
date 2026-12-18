import { type Project, cueSchema, storySchema, makeProject } from './model.ts'
import { z } from 'zod'
import { planSchema } from './plan.ts'
import { markSchema } from './marks.ts'
import { codeSchema } from './code.ts'
import { themeIds, type ThemeId } from './theme.ts'
import { zipSync, unzipSync, strFromU8, strToU8, type Zippable } from 'fflate'
const database = new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open('akis-studio', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('projects', { keyPath: 'id' })
  r.onerror = () => reject(r.error)
  r.onsuccess = () => resolve(r.result)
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
export const save = (p: Project) => run((s) => s.put(p))
export const erase = (id: string) => run((s) => s.delete(id))
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export async function backup(p: Project) {
  const files: Zippable = {}
  for (const [i, s] of p.scenes.entries())
    if (s.voice) files[i + '.audio'] = new Uint8Array(await s.voice.arrayBuffer())
  files['project.json'] = strToU8(
    JSON.stringify({ ...p, scenes: p.scenes.map((s) => ({ ...s, voice: s.voice?.type })) }),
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
        trim: z.number().min(0).max(600).optional(),
        gain: z.number().min(0).max(2).optional(),
        part: z.literal('opening').optional(),
        marks: z.array(markSchema).max(500).optional(),
        code: codeSchema.optional(),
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
      f.compression === 0 && f.size === f.originalSize && /^(project\.json|\d+\.audio)$/.test(f.name),
  })
  const p = schema.parse(JSON.parse(strFromU8(files['project.json'])))
  const result = makeProject(p.name, p)
  result.cards = p.cards
  result.plan = p.plan
  result.theme = p.theme
  result.scenes.forEach((s, i) => {
    const { voice, trim, gain, part, marks } = p.scenes[i]
    if (marks?.some((m) => m.t >= s.seconds)) throw Error('İşaret zamanları geçersiz.')
    s.marks = marks
    s.code = p.scenes[i].code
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
