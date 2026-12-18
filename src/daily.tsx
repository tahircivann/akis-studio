import { useEffect, useState } from 'react'
import { ArrowRight, CalendarCheck2, Check, Clock3, Mic, RotateCcw } from 'lucide-react'
import { clock, dueCards, review, type Project } from './model'
import { Dialog } from './ui'
type Entry = { id: string; index: number }
export function Daily({ projects, change }: { projects: Project[]; change: (p: Project) => void }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])
  const due = dueCards(projects, now)
  const [queue, setQueue] = useState<Entry[] | null>(null)
  const [total, setTotal] = useState(0)
  const [show, reveal] = useState(false)
  const [began, begin] = useState(0)
  const [elapsed, time] = useState(0)
  const [again, miss] = useState(0)
  useEffect(() => {
    if (!began || show) return
    const id = setInterval(() => time((Date.now() - began) / 1000), 250)
    return () => clearInterval(id)
  }, [began, show])
  const item = queue?.[0]
  const p = projects.find((x) => x.id === item?.id)
  const card = p && item ? p.cards[item.index] : null
  const difficult = projects
    .map((p) => ({ p, misses: p.cards.reduce((n, c) => n + (c.misses || 0), 0) }))
    .filter((d) => d.misses)
    .sort((a, b) => b.misses - a.misses)
    .slice(0, 4)
  function start() {
    setQueue(due.map(({ id, index }) => ({ id, index })))
    setTotal(due.length)
    miss(0)
    reveal(false)
    begin(Date.now())
    time(0)
  }
  function grade(known: boolean) {
    if (!p || !item || !queue) return
    change({ ...p, cards: p.cards.map((c, i) => (i === item.index ? review(c, known) : c)) })
    if (!known) miss(again + 1)
    setNow(Date.now())
    reveal(false)
    time(0)
    begin(queue.length > 1 ? Date.now() : 0)
    setQueue(queue.slice(1))
  }
  function close() {
    setQueue(null)
    begin(0)
  }
  return (
    <section className="daily panel">
      <div className="row">
        <div>
          <h2>
            <CalendarCheck2 />
            Bugünkü tekrar
          </h2>
          <p>
            {new Set(due.map((d) => d.id)).size} projede {due.length} kart · Toplam{' '}
            {projects.reduce((n, p) => n + p.cards.length, 0)} kart
          </p>
        </div>
        <button className="primary" disabled={!due.length} onClick={start}>
          {due.length ? 'Provaya başla' : 'Tamamlandı'}
          <ArrowRight />
        </button>
      </div>
      {difficult.length > 0 && (
        <div className="difficult">
          <small>En çok zorlandığın konular · tekrar sayısı</small>
          {difficult.map(({ p, misses }) => (
            <span key={p.id}>
              {p.name} · {misses}
            </span>
          ))}
        </div>
      )}
      {queue && (
        <Dialog title="Günlük prova" close={close} wide>
          {card && p ? (
            <>
              <div className="row">
                <span className="mint">{p.name}</span>
                <small>
                  {total - queue.length + 1} / {total}
                </small>
              </div>
              <progress value={total - queue.length + 1} max={total} />
              <h2>{card.q}</h2>
              <div className="timer">
                <Clock3 />
                {clock(elapsed)}
              </div>
              {show ? (
                <div className="answer">
                  <b>Örnek cevap</b>
                  <p>{card.a}</p>
                </div>
              ) : (
                <p>
                  <Mic /> Cevabını sesli anlat. Yalnızca süre ölçülür, ses kaydedilmez.
                </p>
              )}
              <footer>
                {show ? (
                  <>
                    <button onClick={() => grade(false)}>
                      <RotateCcw />
                      Tekrar et
                    </button>
                    <button className="primary" onClick={() => grade(true)}>
                      <Check />
                      Biliyorum
                    </button>
                  </>
                ) : (
                  <button className="primary" onClick={() => reveal(true)}>
                    Cevabı göster
                  </button>
                )}
              </footer>
            </>
          ) : (
            <>
              <h3>{total} kartı tamamladın</h3>
              <p>
                {total - again} kart ileriki günlere planlandı. {again} kart bugün yeniden
                çalışılabilir.
              </p>
              <footer>
                <button className="primary" onClick={close}>
                  Bitti
                </button>
              </footer>
            </>
          )}
        </Dialog>
      )}
    </section>
  )
}
