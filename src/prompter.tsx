import { useEffect, useRef, useState } from 'react'
import { sentences, sentenceAt } from './script'
import { words } from './plan'

// The narration as a prompter: one sentence lit at a time. While recording it moves at the
// speaker's own pace; a click or the arrow keys put it back where the speaker really is.
export function Prompter({
  text,
  elapsed,
  wpm,
}: {
  text: string
  elapsed: number | null
  wpm: number
}) {
  const list = sentences(text)
  const [shift, setShift] = useState(0)
  const [manual, setManual] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const startOf = (k: number) => list.slice(0, k).reduce((t, s) => t + (words(s) / wpm) * 60 + 0.3, 0)
  const now = elapsed === null ? manual : sentenceAt(list, Math.max(0, elapsed - shift), wpm)
  const go = (k: number) => {
    const to = Math.max(0, Math.min(list.length - 1, k))
    if (elapsed === null) setManual(to)
    else setShift(elapsed - startOf(to) - 0.05)
  }
  useEffect(() => {
    box.current?.querySelector('.now')?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, [now])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault()
        go(now + 1)
      }
      if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault()
        go(now - 1)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  if (!list.length) return <div className="reading">Bu sahnede konuşma notu yok.</div>
  return (
    <div className="reading prompter" ref={box} aria-live="off">
      {list.map((s, k) => (
        <span
          key={k}
          className={k === now ? 'now' : k < now ? 'said' : ''}
          aria-current={k === now ? 'true' : undefined}
          onClick={() => go(k)}
        >
          {s}{' '}
        </span>
      ))}
      <small>↑ ↓ ya da tıklayarak cümleyi kaydır · {wpm} sözcük/dk</small>
    </div>
  )
}
