import { useEffect, useState } from 'react'
import { Play, Square, Plus, Trash2, Download, Timer, Users } from 'lucide-react'
import {
  type Flow,
  type Session,
  type Answer,
  meter,
  loadSessions,
  saveSessions,
  loadAnswers,
  saveAnswers,
  compare,
  comprehension,
  report,
} from './metrics'
import { pilots } from './pilots'
import { download } from './storage'
import { Dialog, Select, Consent } from './ui'

const topics = Object.keys(pilots)
const topicOptions = Object.fromEntries(topics.map((t) => [t, t]))
const minutes = (ms: number | null) => (ms === null ? '—' : (ms / 60000).toFixed(1) + ' dk')
// Time the same lesson in 2.0 (entered by hand) and in the new flow (measured here),
// and record anonymously whether viewers could explain the cause and the limit.
export function MeasurePanel({ close }: { close: () => void }) {
  const [sessions, setSessions] = useState(loadSessions)
  const [answers, setAnswers] = useState(loadAnswers)
  const [topic, setTopic] = useState(topics[0])
  const [flow, setFlow] = useState<Flow>('yeni')
  const [, tick] = useState(0)
  const [manual, setManual] = useState({ minutes: '', clicks: '', retakes: '', render: '' })
  useEffect(() => {
    const off = meter.subscribe(() => {
      setSessions(loadSessions())
      tick((n) => n + 1)
    })
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => {
      off()
      clearInterval(id)
    }
  }, [])
  const live = meter.current
  const store = (next: Session[]) => {
    setSessions(next)
    saveSessions(next)
  }
  const storeAnswers = (next: Answer[]) => {
    setAnswers(next)
    saveAnswers(next)
  }
  const c = compare(sessions, topic)
  const u = comprehension(answers, topic)
  const list = answers.filter((a) => a.topic === topic)
  return (
    <Dialog title="Pilot ölçümleri" close={close} wide>
      <p>
        Ölçümler bu tarayıcıda kalır, katılımcı adı tutulmaz. Aynı ders ve cihazla 2.0 sürümündeki
        süreyi elle gir, yeni akışı burada ölç. Render ve bekleme süresi ayrı tutulur.
      </p>
      <div className="pair">
        <label>
          Ders
          <Select label="Ders" value={topic} options={topicOptions} onChange={setTopic} />
        </label>
        <label>
          Akış
          <Select
            label="Akış"
            value={flow}
            options={{ yeni: 'Yeni akış · otomatik ölç', '2.0': 'Akış Studio 2.0 · elle gir' }}
            onChange={(v) => setFlow(v as Flow)}
          />
        </label>
      </div>
      {flow === 'yeni' ? (
        <div className="row">
          {live ? (
            <>
              <span className="mint">
                <Timer /> {live.topic} · {minutes(live.activeMs)} aktif · {live.clicks} tık ·{' '}
                {live.retakes} tekrar kayıt · {live.renderMs.length} render
              </span>
              <span className="grow" />
              <button className="primary" onClick={() => meter.stop()}>
                <Square /> Ölçümü bitir
              </button>
            </>
          ) : (
            <button className="primary" onClick={() => meter.start(topic, 'yeni')}>
              <Play /> Ölçümü başlat
            </button>
          )}
        </div>
      ) : (
        <div className="row">
          {(
            [
              ['minutes', 'Aktif düzenleme (dk)'],
              ['clicks', 'Tıklama'],
              ['retakes', 'Tekrar kayıt'],
              ['render', 'Render (sn)'],
            ] as const
          ).map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                type="number"
                min={0}
                value={manual[k]}
                onChange={(e) => setManual({ ...manual, [k]: e.target.value })}
              />
            </label>
          ))}
          <button
            disabled={!manual.minutes}
            onClick={() => {
              store([
                ...sessions,
                {
                  id: crypto.randomUUID(),
                  topic,
                  flow: '2.0',
                  started: Date.now(),
                  manual: true,
                  activeMs: +manual.minutes * 60000,
                  clicks: +manual.clicks || 0,
                  retakes: +manual.retakes || 0,
                  renderMs: manual.render ? [+manual.render * 1000] : [],
                },
              ])
              setManual({ minutes: '', clicks: '', retakes: '', render: '' })
            }}
          >
            <Plus /> Ekle
          </button>
        </div>
      )}
      <table className="metrics">
        <thead>
          <tr>
            <th>Akış</th>
            <th>Aktif</th>
            <th>Tık</th>
            <th>Tekrar</th>
            <th>Render</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {sessions
            .filter((s) => s.topic === topic)
            .map((s) => (
              <tr key={s.id}>
                <td>
                  {s.flow}
                  {s.manual ? ' · elle' : ''}
                </td>
                <td>{minutes(s.activeMs)}</td>
                <td>{s.clicks}</td>
                <td>{s.retakes}</td>
                <td>{s.renderMs.map((r) => (r / 1000).toFixed(1)).join(', ') || '—'}</td>
                <td>
                  <button
                    className="icon"
                    title="Sil"
                    onClick={() => store(sessions.filter((x) => x.id !== s.id))}
                  >
                    <Trash2 />
                  </button>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      <p>
        Medyan aktif düzenleme · 2.0 {minutes(c.old.active)} (n={c.old.n}) · yeni{' '}
        {minutes(c.now.active)} (n=
        {c.now.n}) ·{' '}
        {c.reduction === null
          ? 'karşılaştırma için iki akıştan da veri gerekli'
          : '%' +
            Math.round(c.reduction * 100) +
            ' azalma, hedef %30 · ' +
            (c.met ? 'karşılandı' : 'karşılanmadı')}
      </p>
      <h3>
        <Users /> Anlama · {u.n} kişi · {u.both} kişi neden ve sınırı açıkladı
      </h3>
      <p>
        Videodan sonra önce serbest anlatım iste. Sorulan problemi veya cevabı ipucu olarak verme.
        Hedef: 5 kişiden en az 4'ü ikisini de açıklasın.
      </p>
      {list.map((a) => (
        <div key={a.id} className="row">
          <b>{a.participant}</b>
          <Consent
            checked={a.cause}
            onChange={(cause) =>
              storeAnswers(answers.map((x) => (x.id === a.id ? { ...x, cause } : x)))
            }
          >
            Hatanın nedeni
          </Consent>
          <Consent
            checked={a.limit}
            onChange={(limit) =>
              storeAnswers(answers.map((x) => (x.id === a.id ? { ...x, limit } : x)))
            }
          >
            Çözümün sınırı
          </Consent>
          <span className="grow" />
          <button
            className="icon"
            title="Sil"
            onClick={() => storeAnswers(answers.filter((x) => x.id !== a.id))}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <footer>
        <button
          onClick={() =>
            storeAnswers([
              ...answers,
              {
                id: crypto.randomUUID(),
                topic,
                participant: 'K' + (list.length + 1),
                cause: false,
                limit: false,
              },
            ])
          }
        >
          <Plus /> Katılımcı ekle
        </button>
        <span className="grow" />
        <button
          onClick={() =>
            download(
              new Blob([report(sessions, answers, topics)], { type: 'text/markdown;charset=utf-8' }),
              'pilot-olcumleri.md',
            )
          }
        >
          <Download /> Raporu indir
        </button>
      </footer>
    </Dialog>
  )
}
