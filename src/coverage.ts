import type { Cue } from './model.ts'

// A coarse energy check only. Background noise and music can also trip it.
export function activeTicks(pcm: Float32Array) {
  const blocks: number[] = []
  for (let i = 0; i < pcm.length; i += 1600) {
    let energy = 0
    const end = Math.min(i + 1600, pcm.length)
    for (let j = i; j < end; j++) energy += pcm[j] * pcm[j]
    if (energy / (end - i) > 0.01 ** 2) blocks.push(i / 1600)
  }
  return blocks
}

export function uncoveredSound(active: number[], cues: Cue[], seconds: number) {
  let k = 0
  let start = 0
  for (const end of [...cues, { from: seconds, to: seconds }]) {
    while (k < active.length && active[k] < Math.round(start * 10)) k++
    if (end.from - start >= 0.8 && active[k + 3] < Math.round(end.from * 10)) return active[k] / 10
    start = end.to
  }
  return null
}
