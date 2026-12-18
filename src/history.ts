import type { Project } from './model.ts'

type Snapshot = { project: Project; pos: number }
// Scenes and blobs are immutable. Reuse their references across edits, including splits.
export class EditHistory {
  past: Snapshot[] = []
  future: Snapshot[] = []
  private group = ''
  private time = 0
  push(current: Snapshot, group = '', now = Date.now()) {
    if (!group || group !== this.group || now - this.time > 850) {
      this.past.push(current)
      if (this.past.length > 40) this.past.shift()
    }
    this.future = []
    this.group = group
    this.time = now
  }
  step(current: Snapshot, redo = false) {
    const next = (redo ? this.future : this.past).pop()
    if (next) (redo ? this.past : this.future).push(current)
    this.group = ''
    return next
  }
}
