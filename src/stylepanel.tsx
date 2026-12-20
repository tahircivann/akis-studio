import { useState } from 'react'
import { Palette, RotateCcw, Smartphone, Tv, TriangleAlert, CheckCircle2 } from 'lucide-react'
import { type Project, type Scene } from './model'
import { themes, themeIds, theme, lowContrast, defaultThemeId, type ThemeId } from './theme'
import { audit } from './readability'
import { Dialog, Art, Consent } from './ui'

type Guides = { show: boolean; right: number; bottom: number; endW: number; endH: number }
const defaults: Guides = { show: true, right: 16, bottom: 24, endW: 42, endH: 56 }
export const preferredTheme = () =>
  (localStorage.getItem('akis-theme') as ThemeId | null) ?? defaultThemeId

// One click applies a style to every scene; scene overrides stay visible and can be reset.
export function StylePanel({
  p,
  index,
  offset,
  change,
  go,
  close,
}: {
  p: Project
  index: number
  offset: number
  change: (p: Project) => void
  go: (index: number) => void
  close: () => void
}) {
  const [guides, setGuides] = useState<Guides>(() => ({
    ...defaults,
    ...JSON.parse(localStorage.getItem('akis-guides') || '{}'),
  }))
  const [preferred, prefer] = useState(preferredTheme())
  const saveGuides = (g: Guides) => {
    setGuides(g)
    localStorage.setItem('akis-guides', JSON.stringify(g))
  }
  const current = (p.theme as ThemeId) ?? defaultThemeId
  const s = p.scenes[index]
  const overrides = p.scenes.filter((x) => x.theme && x.theme !== current).length
  const look = (x: Scene) => ({ ...x, look: x.theme ?? p.theme })
  const findings = audit(p.scenes.map(look))
  const setScene = (theme?: string) =>
    change({ ...p, scenes: p.scenes.map((x, i) => (i === index ? { ...x, theme } : x)) })
  return (
    <Dialog title="Kanal stili" close={close} wide>
      <div className="themes">
        {themeIds.map((id) => {
          const low = lowContrast(themes[id])
          return (
            <button
              key={id}
              aria-pressed={current === id}
              className="themeCard"
              style={{ background: themes[id].bg, color: themes[id].title }}
              onClick={() => change({ ...p, theme: id })}
            >
              <b>{themes[id].name}</b>
              <span className="swatches">
                {(['info', 'ok', 'fail', 'warn'] as const).map((k) => (
                  <i key={k} style={{ background: themes[id][k] }} />
                ))}
              </span>
              <small>
                {low.length ? (
                  <>
                    <TriangleAlert /> {low.length} düşük kontrast
                  </>
                ) : (
                  <>
                    <CheckCircle2 /> Tüm metinler en az 4,5:1
                  </>
                )}
              </small>
            </button>
          )
        })}
      </div>
      <div className="row">
        <button
          className="primary"
          onClick={() =>
            change({ ...p, theme: current, scenes: p.scenes.map((x) => ({ ...x, theme: undefined })) })
          }
        >
          <Palette />
          Tüm sahnelere uygula{overrides ? ' · ' + overrides + ' özel ayar sıfırlanır' : ''}
        </button>
        <span className="grow" />
        <button
          disabled={preferred === current}
          onClick={() => {
            localStorage.setItem('akis-theme', current)
            prefer(current)
          }}
        >
          {preferred === current ? 'Varsayılan stilin' : 'Yeni projelerde varsayılan yap'}
        </button>
      </div>
      <div className="sfx">
        <label className="consent">
          <input
            type="checkbox"
            checked={!!p.sfx}
            onChange={(e) => change({ ...p, sfx: e.target.checked ? 1 : undefined })}
          />
          Ses efektleri
        </label>
        {!!p.sfx && (
          <label className="inline">
            Düzey
            <input
              type="range"
              aria-label="Ses efekti düzeyi"
              min={0.1}
              max={1}
              step={0.1}
              value={p.sfx}
              onChange={(e) => change({ ...p, sfx: Number(e.target.value) })}
            />
          </label>
        )}
        <small>
          Veri akışı, hata, düzelme, sayaç ve komutlar sesle duyulur. Anlatım sırasında efektler sesinin
          en az 12 dB altında kalır.
        </small>
      </div>
      <div className="row">
        <label className="inline">
          Bu sahne
          <select
            aria-label="Sahne stili"
            value={s.theme ?? ''}
            onChange={(e) => setScene(e.target.value || undefined)}
          >
            <option value="">Proje stili · {theme(p.theme).name}</option>
            {themeIds.map((id) => (
              <option key={id} value={id}>
                {themes[id].name}
              </option>
            ))}
          </select>
        </label>
        {s.theme && (
          <button onClick={() => setScene(undefined)}>
            <RotateCcw />
            Sahneye özel ayarı geri al
          </button>
        )}
      </div>
      <div className="devices">
        <figure>
          <figcaption>
            <Smartphone /> Telefon · 360 px
          </figcaption>
          <div className="device phone">
            <Art vertical scene={look(s)} index={index} t={offset} />
            {guides.show && (
              <div className="guides" aria-hidden>
                <i
                  className="guide"
                  style={{ right: 0, top: '30%', width: guides.right + '%', height: '55%' }}
                />
                <i
                  className="guide"
                  style={{ left: 0, bottom: 0, width: '100%', height: guides.bottom + '%' }}
                />
              </div>
            )}
          </div>
        </figure>
        <figure>
          <figcaption>
            <Tv /> TV · 16:9
          </figcaption>
          <div className="device tv">
            <Art scene={look(s)} index={index} t={offset} />
            {guides.show && (
              <div className="guides" aria-hidden>
                <i className="guide safe" />
                <i
                  className="guide"
                  style={{
                    right: '5%',
                    bottom: '8%',
                    width: guides.endW + '%',
                    height: guides.endH + '%',
                  }}
                />
              </div>
            )}
          </div>
        </figure>
      </div>
      <details>
        <summary>Kılavuzlar · dışa aktarılmaz</summary>
        <Consent checked={guides.show} onChange={(show) => saveGuides({ ...guides, show })}>
          Kılavuzları göster
        </Consent>
        {(
          [
            ['right', 'Shorts sağ düğmeler (%)', 5, 30],
            ['bottom', 'Shorts alt bilgi alanı (%)', 10, 40],
            ['endW', 'Bitiş ekranı genişliği (%)', 20, 90],
            ['endH', 'Bitiş ekranı yüksekliği (%)', 20, 90],
          ] as const
        ).map(([key, label, min, max]) => (
          <label key={key}>
            {label} · {guides[key]}
            <input
              type="range"
              min={min}
              max={max}
              value={guides[key]}
              onChange={(e) => saveGuides({ ...guides, [key]: +e.target.value })}
            />
          </label>
        ))}
      </details>
      <h3>Okunurluk denetimi · {findings.length ? findings.length + ' sorun' : 'sorun yok'}</h3>
      <ul className="findings">
        {findings.map((f, i) => (
          <li key={i}>
            <TriangleAlert />
            <span>
              {String(f.index + 1).padStart(2, '0')} · {p.scenes[f.index].title} · {f.aspect} · {f.text}
            </span>
            <span className="grow" />
            <button onClick={() => go(f.index)}>Sahneye git</button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
