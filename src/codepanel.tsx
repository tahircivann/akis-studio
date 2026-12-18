import { useState } from 'react'
import { Trash2, Link2, TriangleAlert, Scissors, Crosshair } from 'lucide-react'
import { type Scene, tick, precise, uid, risk } from './model'
import {
  type Code,
  type Lang,
  languages,
  emptyCode,
  codeLines,
  tokenize,
  secretInCode,
  invalidLinks,
  longLines,
  splitLine,
  relink,
  limits,
} from './code'
import { nodeLabels } from './render'
import { Dialog, Select, Consent } from './ui'

// Paste code, pick a line, pick a node: two selections make one link at the current time.
export function CodePanel({
  scene,
  offset,
  vertical,
  extra,
  apply,
  seek,
  close,
}: {
  scene: Scene
  offset: number
  vertical: boolean
  extra: string
  apply: (code: Code | undefined, group?: string) => void
  seek: (t: number) => void
  close: () => void
}) {
  const code = scene.code ?? emptyCode()
  // The draft lives only here until it passes the secret check, so secrets are never saved.
  const [draft, write] = useState(code.text)
  const [line, pick] = useState<number | null>(null)
  const check = (text: string) =>
    secretInCode(text) || (extra.trim() ? risk(text.replace(/[/:.@=]/g, ' '), extra) : '')
  const warn = check(draft)
  const nodes = nodeLabels(scene.kind)
  const lines = codeLines(code.text)
  const bad = invalidLinks(code)
  const long = longLines(code, vertical)
  const save = (next: Partial<Code>, group = '') => apply({ ...code, ...next }, group)
  function edit(text: string) {
    write(text)
    if (!check(text)) apply(relink(code, text), scene.id + 'code')
  }
  return (
    <Dialog title={'Kod ve diyagram · ' + scene.title} close={close} wide>
      <div className="pair">
        <label>
          Dil
          <Select
            label="Dil"
            value={code.lang}
            options={languages}
            onChange={(v) => save({ lang: v as Lang })}
          />
        </label>
        <label>
          Dikey düzen
          <Select
            label="Dikey düzen"
            value={code.layout}
            options={{ stack: 'Alt alta', sequence: 'Ardışık · önce kod, sonra diyagram' }}
            onChange={(v) => save({ layout: v as Code['layout'] })}
          />
        </label>
      </div>
      <label>
        Kod · yalnızca gösterilir, çalıştırılmaz
        <textarea
          className="compact codeInput"
          rows={6}
          maxLength={12000}
          spellCheck={false}
          value={draft}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      {warn && (
        <p className="warn">
          <TriangleAlert />
          {warn} Bu metin kaydedilmedi.
        </p>
      )}
      {long.length > 0 && (
        <div className="warn">
          <TriangleAlert />
          {long.length} satır {vertical ? limits.vertical : limits.horizontal} karakteri aşıyor ve
          kesilerek gösterilecek. Satırı böl veya odak penceresiyle yalnız ilgili kısmı göster.
          {long.slice(0, 3).map((l) => (
            <button
              key={l.line}
              onClick={() =>
                edit(splitLine(code.text, l.line, vertical ? limits.vertical : limits.horizontal))
              }
            >
              <Scissors />
              {l.line + 1}. satırı böl
            </button>
          ))}
        </div>
      )}
      <div className="row">
        <Consent checked={code.zoom} onChange={(zoom) => save({ zoom })}>
          Etkin satıra yakınlaş
        </Consent>
        <label className="inline">
          İlk görünen satır
          <input
            type="number"
            min={1}
            max={Math.max(1, lines.length)}
            disabled={code.zoom}
            value={code.first + 1}
            onChange={(e) =>
              save({ first: Math.max(0, Math.min(399, Math.round(+e.target.value || 1) - 1)) })
            }
          />
        </label>
      </div>
      <h3>1 · Satır seç</h3>
      <ol className="codeView">
        {lines.map((text, i) => (
          <li key={i}>
            <button aria-pressed={line === i} onClick={() => pick(line === i ? null : i)}>
              <span className="ln">{i + 1}</span>
              {tokenize(text, code.lang).map((t, k) => (
                <span key={k} className={'tok ' + t.kind}>
                  {t.text}
                </span>
              ))}
            </button>
          </li>
        ))}
      </ol>
      <h3>2 · Diyagramdaki hedefi seç · {precise(offset)}</h3>
      <div className="row">
        {nodes.length ? (
          nodes.map((label, node) => (
            <button
              key={node}
              disabled={line === null || !code.text.trim() || !!warn}
              onClick={() => {
                save({
                  links: [
                    ...code.links,
                    { id: uid().slice(0, 8), line: line!, node, t: tick(offset), text: lines[line!] },
                  ],
                })
                pick(null)
              }}
            >
              <Link2 />
              {label}
            </button>
          ))
        ) : (
          <small>Bu animasyonda düğüm yok. Bağlantı için diyagramlı bir animasyon seç.</small>
        )}
      </div>
      <div className="markList">
        {code.links.map((l) => (
          <div key={l.id} className="row">
            <span className={bad.has(l.id) ? 'warn' : ''}>
              {l.line + 1}. satır → {nodes[l.node] ?? 'Düğüm yok'}
              {bad.has(l.id) && ' · Kod değişti'}
            </span>
            <span className="grow" />
            <input
              aria-label="Bağlantı zamanı (sn)"
              type="number"
              step="0.1"
              min={0}
              max={scene.seconds}
              value={l.t}
              onChange={(e) =>
                save(
                  {
                    links: code.links.map((k) =>
                      k.id === l.id
                        ? {
                            ...k,
                            t: Math.max(0, Math.min(tick(scene.seconds - 0.1), tick(+e.target.value))),
                          }
                        : k,
                    ),
                  },
                  'link' + l.id,
                )
              }
            />
            {bad.has(l.id) && line !== null && (
              <button
                onClick={() =>
                  save({
                    links: code.links.map((k) =>
                      k.id === l.id ? { ...k, line, text: lines[line] } : k,
                    ),
                  })
                }
              >
                Seçili satıra bağla
              </button>
            )}
            <button className="icon" title="Bu ana git" onClick={() => seek(l.t)}>
              <Crosshair />
            </button>
            <button
              className="icon"
              title="Bağlantıyı sil"
              onClick={() => save({ links: code.links.filter((k) => k.id !== l.id) })}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </div>
      <footer>
        <button disabled={!scene.code} onClick={() => apply(undefined)}>
          Kodu sahneden kaldır
        </button>
        <span className="grow" />
        <button className="primary" onClick={close}>
          Bitti
        </button>
      </footer>
    </Dialog>
  )
}
