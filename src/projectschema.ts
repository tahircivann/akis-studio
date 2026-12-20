import { z } from 'zod'
import { demoSchema, maxDemoBytes } from './demo.ts'
import { cueSchema, storySchema, makeProject, type Project } from './model.ts'
import { planSchema } from './plan.ts'
import { markSchema } from './marks.ts'
import { codeSchema } from './code.ts'
import { diagramSchema } from './diagram.ts'
import { sfxLevel } from './sfx.ts'
import { themeIds, type ThemeId } from './theme.ts'

// The stored shape of a project, shared by .akis backups and YAML files.
export const projectSchema = storySchema.extend({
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
        said: z.array(z.number().min(0).max(600)).max(200).optional(),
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
  // Event sound effects: true, or a level from 0 to 1.
  sfx: z.union([z.boolean(), z.number().min(0).max(1)]).optional(),
  // Cold open: true, or the scene number to take it from.
  hook: z.union([z.boolean(), z.number().int().min(1).max(40)]).optional(),
})
export type ProjectData = z.infer<typeof projectSchema>
// Build a project from checked data; media(i, kind) returns the recording of scene i.
export function assemble(
  p: ProjectData,
  media: (i: number, kind: 'audio' | 'demo') => Blob | undefined,
): Project {
  const result = makeProject(p.name, p)
  result.cards = p.cards
  result.plan = p.plan
  result.theme = p.theme
  if (sfxLevel(p.sfx)) result.sfx = sfxLevel(p.sfx)
  if (p.hook) result.hook = p.hook
  result.scenes.forEach((s, i) => {
    const { voice, trim, gain, part, marks, demo } = p.scenes[i]
    if (demo) {
      const data = media(i, 'demo')
      if (!data?.size || data.size > maxDemoBytes) throw Error('Ekran demosu eksik veya çok büyük.')
      s.demo = { ...demo, video: data.type ? data : new Blob([data], { type: 'video/webm' }) }
    }
    if (marks?.some((m) => m.t >= s.seconds)) throw Error('İşaret zamanları geçersiz.')
    s.marks = marks
    s.code = p.scenes[i].code
    s.diagram = p.scenes[i].diagram
    s.theme = p.scenes[i].theme
    s.sim = p.scenes[i].sim
    s.said = p.scenes[i].said
    if (part) s.part = part
    const cues = p.scenes[i].cues
    if (cues?.some((c, i) => c.to > s.seconds || (i > 0 && c.from < cues[i - 1].to)))
      throw Error('Altyazı zamanları geçersiz.')
    s.cues = cues
    s.trim = trim
    s.gain = gain
    if (voice !== undefined) {
      const data = media(i, 'audio')
      if (!data) throw Error('Ses dosyası eksik.')
      s.voice = data.type === voice ? data : new Blob([data], { type: voice })
    }
  })
  return result
}
