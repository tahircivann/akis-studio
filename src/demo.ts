import { z } from 'zod'

export const maxDemoSeconds = 60
export const maxDemoBytes = 32 * 1024 * 1024
const point = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
export const demoSchema = z.object({
  duration: z
    .number()
    .positive()
    .max(maxDemoSeconds + 1),
  offset: z.number().nonnegative().max(600),
  camera: z
    .object({
      enabled: z.boolean(),
      from: point,
      to: point,
      start: z
        .number()
        .min(0)
        .max(maxDemoSeconds + 1),
      end: z
        .number()
        .min(0)
        .max(maxDemoSeconds + 1),
      zoom: z.number().min(1).max(4),
    })
    .refine((c) => c.end > c.start),
})
export type Demo = z.infer<typeof demoSchema> & { video: Blob }
export type Camera = Demo['camera']
export type Point = z.infer<typeof point>
export type Mask = Point & { width: number; height: number }
export type DemoFrame = { image: CanvasImageSource; width: number; height: number }
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
export const demoTime = (demo: Demo, time: number) => Math.min(demo.offset + time, demo.duration)

export function cameraFrame(width: number, height: number, time: number, camera: Camera) {
  const ratio = clamp((time - camera.start) / (camera.end - camera.start), 0, 1)
  const eased = ratio * ratio * (3 - 2 * ratio)
  const zoom = camera.enabled ? camera.zoom : 1
  const w = width / zoom,
    h = height / zoom
  const x = (camera.from.x + (camera.to.x - camera.from.x) * eased) * width
  const y = (camera.from.y + (camera.to.y - camera.from.y) * eased) * height
  return { x: clamp(x - w / 2, 0, width - w), y: clamp(y - h / 2, 0, height - h), w, h }
}

export function paintMasked(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  mask: Mask | null,
) {
  const { width, height } = ctx.canvas
  ctx.drawImage(image, 0, 0, width, height)
  if (mask) {
    // Cover partially sampled pixels at the edges before any frame is encoded.
    const x = Math.floor(mask.x * width) - 2
    const y = Math.floor(mask.y * height) - 2
    const right = Math.ceil((mask.x + mask.width) * width) + 2
    const bottom = Math.ceil((mask.y + mask.height) * height) + 2
    ctx.fillStyle = '#090c12'
    ctx.fillRect(x, y, right - x, bottom - y)
  }
}
