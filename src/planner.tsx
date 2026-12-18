import { useEffect, useRef, useState } from 'react'
import { Play, Sparkles, TriangleAlert, Gauge, RefreshCw } from 'lucide-react'
import { type Project, type Kind, templates, clock, checkProject, riskAcross } from './model'
import {
  type Plan,
  type PlanCard,
  type PlanDraft,
  roles,
  target,
  estimate,
  measuredWpm,
  planFromQuestion,
  planScenes,
  swapOpening,
  applyDraft,
  openingId,
} from './plan'
import { draftPlan } from './generate'
import { type Settings } from './sections'
import { Dialog, Select, Confirm } from './ui'

const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname)
export function PlanPanel({
  p,
  change,
  settings,
  rehearse,
  close,
}: {
  p: Project
  change: (p: Project, group?: string) => void
  settings: Settings
  rehearse: (seconds: number) => void
  close: () => void
}) {
  const plan = p.plan
  const [tab, setTab] = useState(plan?.active ?? 0)
  const [question, ask] = useState(p.name)
  const [audience, setAudience] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [suggestion, suggest] = useState<PlanDraft | null>(null)
  const [busy, setBusy] = useState(false),
    [error, fail] = useState('')
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])
  if (!plan) {
    const warn = riskAcross([question, audience], settings.extra)
    return (
      <Dialog title="Sahne planı" close={close}>
        <p>
          Teknik soruyu yaz. Gözlem, neden, çalışır örnek, bedel ve karar için beş düzenlenebilir kart
          ile iki farklı açılış oluşur. Model gerekmez.
        </p>
        <label>
          Teknik soru
          <input maxLength={200} value={question} onChange={(e) => ask(e.target.value)} />
        </label>
        <label>
          Hedef izleyici
          <input
            maxLength={120}
            placeholder="Backend geliştiricileri"
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
          />
        </label>
        {warn && <p className="warn">{warn}</p>}
        <footer>
          <button onClick={close}>Vazgeç</button>
          <button
            className="primary"
            disabled={!question.trim() || !!warn}
            onClick={() => change({ ...p, plan: planFromQuestion(question, audience) })}
          >
            Plan oluştur
          </button>
        </footer>
      </Dialog>
    )
  }
  const save = (next: Plan, group = '') => change({ ...p, plan: next }, group)
  const card = (i: number, v: Partial<PlanCard>) =>
    save(
      { ...plan, cards: plan.cards.map((c, k) => (k === i ? { ...c, ...v, edited: true } : c)) },
      'plan' + i + Object.keys(v)[0],
    )
  const opening = plan.openings[tab]
  const setOpening = (v: Partial<typeof opening>) =>
    save(
      {
        ...plan,
        openings: plan.openings.map((o, k) => (k === tab ? { ...o, ...v } : o)) as Plan['openings'],
      },
      'opening' + tab + Object.keys(v)[0],
    )
  const warning = checkProject(p, settings.extra)
  const est = estimate(plan)
  const measured = measuredWpm(p.scenes)
  const hasBody = p.scenes.some((s) => s.part !== openingId)
  const voiced = p.scenes.filter((s) => s.part !== openingId && s.voice).length
  function build() {
    const opening = p.scenes.find((s) => s.part === openingId)
    const [first, ...body] = planScenes(plan!)
    change({ ...p, scenes: [opening ?? first, ...body] })
    close()
  }
  function rehearseOpening() {
    const next = { ...plan!, active: tab }
    change({ ...p, plan: next, scenes: swapOpening(p.scenes, next, tab) })
    rehearse(opening.seconds)
    close()
  }
  async function requestDraft() {
    setBusy(true)
    fail('')
    suggest(null)
    const ctl = (abort.current = new AbortController())
    try {
      suggest(await draftPlan(plan!, settings.extra, settings.model, settings.budget, ctl.signal))
    } catch (e) {
      if (!ctl.signal.aborted)
        fail(
          e instanceof TypeError
            ? 'Ollama bağlantısı kurulamadı. Notların değişmedi.'
            : (e as Error).message,
        )
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title="Sahne planı" close={close} wide>
      {warning && (
        <p className="warn" role="alert">
          Kayıt bekliyor. {warning}
        </p>
      )}
      <div className="pair">
        <label>
          Teknik soru
          <input
            maxLength={200}
            value={plan.question}
            onChange={(e) => save({ ...plan, question: e.target.value }, 'question')}
          />
        </label>
        <label>
          Hedef izleyici
          <input
            maxLength={120}
            value={plan.audience}
            onChange={(e) => save({ ...plan, audience: e.target.value }, 'audience')}
          />
        </label>
      </div>
      <h3>Açılış · ilk {opening.seconds} saniye</h3>
      <div className="segments">
        {plan.openings.map((o, i) => (
          <button key={i} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {i === plan.active ? '● ' : ''}Açılış {i === 0 ? 'A' : 'B'}
          </button>
        ))}
      </div>
      <div className="pair">
        <label>
          Video başlığı
          <input
            maxLength={100}
            value={opening.title}
            onChange={(e) => setOpening({ title: e.target.value })}
          />
        </label>
        <label>
          Kapak yazısı
          <input
            maxLength={64}
            value={opening.cover}
            onChange={(e) => setOpening({ cover: e.target.value || ' ' })}
          />
        </label>
      </div>
      <label>
        Açılış konuşması
        <textarea
          className="compact"
          rows={2}
          maxLength={2500}
          value={opening.hook}
          onChange={(e) => setOpening({ hook: e.target.value })}
        />
      </label>
      <div className="row">
        <label className="inline">
          Süre (sn)
          <input
            type="number"
            min={3}
            max={60}
            value={opening.seconds}
            onChange={(e) =>
              setOpening({ seconds: Math.min(60, Math.max(3, Math.round(+e.target.value || 15))) })
            }
          />
        </label>
        <span className="grow" />
        <button disabled={!!warning} onClick={rehearseOpening}>
          <Play />
          Bu açılışla prova et
        </button>
      </div>
      <h3>Gövde · beş kart</h3>
      <div className="planCards">
        {plan.cards.map((c, i) => (
          <article key={c.role} className="planCard">
            <header>
              <b>
                {i + 1}. {roles[c.role]}
              </b>
              {c.edited && <small>Düzenlendi</small>}
            </header>
            <input
              aria-label={roles[c.role] + ' başlığı'}
              maxLength={64}
              value={c.title}
              onChange={(e) => card(i, { title: e.target.value || ' ' })}
            />
            <textarea
              className="compact"
              aria-label={roles[c.role] + ' konuşma notu'}
              rows={3}
              maxLength={2500}
              value={c.note}
              onChange={(e) => card(i, { note: e.target.value })}
            />
            <div className="pair">
              <Select
                label="Görünen öğe"
                value={c.visual}
                options={templates}
                onChange={(v) => card(i, { visual: v as Kind })}
              />
              <input
                aria-label="Hedef süre (sn)"
                type="number"
                min={1}
                max={600}
                value={c.seconds}
                onChange={(e) =>
                  card(i, { seconds: Math.min(600, Math.max(1, Math.round(+e.target.value || 1))) })
                }
              />
            </div>
            <input
              aria-label="Kaynak"
              placeholder="Kaynak"
              maxLength={300}
              value={c.source}
              onChange={(e) => card(i, { source: e.target.value })}
            />
          </article>
        ))}
      </div>
      <h3>
        <Gauge /> Süre tahmini · {clock(est.total)} / hedef {clock(target.min)}–{clock(target.max)}
      </h3>
      <div className="row">
        <label className="inline">
          Konuşma hızı (sözcük/dk)
          <input
            type="number"
            min={60}
            max={260}
            value={plan.wpm}
            onChange={(e) =>
              save(
                { ...plan, wpm: Math.min(260, Math.max(60, Math.round(+e.target.value || 130))) },
                'wpm',
              )
            }
          />
        </label>
        {measured && measured !== plan.wpm && (
          <button onClick={() => save({ ...plan, wpm: measured })}>Prova kaydından · {measured}</button>
        )}
        {!measured && <small>Prova kaydı yok. Tahmini değeri düzenleyebilirsin.</small>}
      </div>
      {est.long.length > 0 && (
        <p className="warn">
          <TriangleAlert />
          Hedefi {clock(est.total - target.max)} aşıyor. Uzun sahneler:{' '}
          {est.long.map((s) => s.title + ' (' + s.seconds + ' sn)').join(', ')}
        </p>
      )}
      {est.short && (
        <p>Video {clock(target.min)} hedefinin altında. Örneği veya bedeli genişletebilirsin.</p>
      )}
      <p>Konuşma notları ve kaynaklar videoya basılmaz.</p>
      {isLocal && (
        <div className="row">
          <button disabled={busy || !!warning} onClick={requestDraft}>
            <Sparkles />
            {busy ? 'Taslak hazırlanıyor…' : 'Yerel modelden not taslağı iste'}
          </button>
          {busy && <button onClick={() => abort.current?.abort()}>İptal</button>}
        </div>
      )}
      {error && <p className="warn">{error}</p>}
      {suggestion && (
        <div className="answer">
          <b>Model taslağı · düzenlediğin kartlar korunur</b>
          {plan.cards.map((c) => (
            <p key={c.role}>
              <b>{roles[c.role]}:</b> {c.edited ? <s>{suggestion[c.role]}</s> : suggestion[c.role]}
            </p>
          ))}
          <footer>
            <button onClick={() => suggest(null)}>Yok say</button>
            <button
              className="primary"
              onClick={() => {
                save(applyDraft(plan, suggestion))
                suggest(null)
              }}
            >
              Taslağı uygula
            </button>
          </footer>
        </div>
      )}
      <footer>
        <button
          onClick={() =>
            save({
              ...plan,
              cards: planFromQuestion(plan.question, plan.audience).cards.map((c, i) =>
                plan.cards[i].edited ? plan.cards[i] : c,
              ),
            })
          }
        >
          <RefreshCw />
          Düzenlenmeyen kartları yenile
        </button>
        <span className="grow" />
        <button onClick={close}>Kapat</button>
        <button
          disabled={!!warning}
          className="primary"
          onClick={() => (hasBody ? setConfirm(true) : build())}
        >
          Sahnelere uygula
        </button>
      </footer>
      {confirm && (
        <Confirm
          title="Gövdeyi plandan oluştur"
          text={
            'Açılış dışındaki sahneler plandaki beş kartla değişecek.' +
            (voiced
              ? ' ' + voiced + ' sahnedeki ses kaydı kaldırılacak. Geri al ile dönebilirsin.'
              : '')
          }
          action={build}
          close={() => setConfirm(false)}
        />
      )}
    </Dialog>
  )
}
