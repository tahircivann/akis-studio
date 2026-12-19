import { useState } from 'react'
import {
  RotateCcw,
  TriangleAlert,
  Smartphone,
  Tv,
  Check,
  Shapes,
  Zap,
  Boxes,
  ListChecks,
} from 'lucide-react'
import { type Scene, risk } from './model'
import {
  type Diagram,
  diagramError,
  diagramFor,
  items,
  itemNames,
  limits,
  palette,
  sample,
  rush,
  zones,
  ledger,
  rowNames,
  states,
  stateNames,
} from './diagram'
import { Dialog, Art } from './ui'
import { ledgerMarks, type Mark } from './marks'

// Reads the draft. Returns the diagram, or the first reason it cannot be used.
export function readDraft(text: string, extra: string): { diagram?: Diagram; error: string } {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (e) {
    return { error: 'JSON okunamadı · ' + (e as Error).message }
  }
  const error = diagramError(value)
  if (error) return { error }
  const diagram = value as Diagram
  const leak = risk(diagram.nodes.map((n) => n.label).join('\n'), extra)
  return leak ? { error: 'Etiket · ' + leak } : { diagram, error: '' }
}

export function DiagramPanel({
  scene,
  index,
  offset,
  extra,
  close,
  apply,
}: {
  scene: Scene
  index: number
  offset: number
  extra: string
  close: () => void
  apply: (diagram: Diagram | undefined, marks?: Mark[]) => void
}) {
  const [draft, write] = useState(() => JSON.stringify(diagramFor(scene), null, 2))
  const [steps, withSteps] = useState(false)
  const { diagram, error } = readDraft(draft, extra)
  const shown = {
    ...scene,
    diagram: diagram ?? scene.diagram,
    marks: steps && !scene.marks?.length ? ledgerMarks() : scene.marks,
  }
  const saved = JSON.stringify(scene.diagram ?? null) === JSON.stringify(diagram ?? null)
  return (
    <Dialog title={'Diyagram · ' + scene.title} close={close} wide>
      <p>
        Sahneyi düğüm ve bağlantılarla tanımla. Geçersiz tanım kaydedilmez. Olaylar ve zamanlama
        İşaretler'den gelir.
      </p>
      <div className="diagramEdit">
        <label>
          Tanım · JSON
          <textarea
            className="mono"
            spellCheck={false}
            rows={20}
            value={draft}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <div className="devices">
          <figure>
            <figcaption>
              <Tv /> 16:9
            </figcaption>
            <div className="device tv">
              <Art scene={shown} index={index} t={offset} />
            </div>
          </figure>
          <figure>
            <figcaption>
              <Smartphone /> 9:16
            </figcaption>
            <div className="device phone">
              <Art vertical scene={shown} index={index} t={offset} />
            </div>
          </figure>
        </div>
      </div>
      {error ? (
        <p className="warn" role="alert">
          <TriangleAlert /> {error}
        </p>
      ) : (
        <p className="mint">
          <Check /> {diagram!.nodes.length}/{limits.nodes} düğüm · {diagram!.edges.length}/
          {limits.edges} bağlantı
        </p>
      )}
      <details>
        <summary>Parçalar ve renkler</summary>
        <p>
          <b>item</b> · {items.map((i) => i + ' (' + itemNames[i] + ')').join(', ')}
        </p>
        <p>
          <b>hue</b> · {Object.keys(palette).join(', ')} · <b>x</b> 0–1600 · <b>y</b> 0–900 ·{' '}
          <b>scale</b> 0.3–2 · <b>label</b> en çok {limits.label} karakter
        </p>
        <p>
          <b>state</b> · {states.map((v) => v + ' (' + stateNames[v] + ')').join(', ')} · normal durum
          için alanı yazma.
        </p>
        <p>
          <b>traffic</b> · çok sayıda istek: <code>route</code> düğüm kimlikleri, <code>count</code> en
          çok {limits.packets}, <code>start</code> ve <code>spread</code> saniye, <code>hop</code> bir
          bağlantıyı geçme süresi, isteğe bağlı <code>fail</code> ({'{'} at, share {'}'}) ve{' '}
          <code>retry</code> ({'{'} after, jitter, max {'}'}). Bekleme her denemede ikiye katlanır.
        </p>
        <p>
          <b>groups</b> · alanlar: <code>id</code>, <code>label</code>, <code>hue</code>,{' '}
          <code>nodes</code> ve isteğe bağlı <code>parent</code> (en çok iki seviye). Bağlantıya{' '}
          <code>"label"</code> ile en çok {limits.edgeLabel} karakterlik not yazılır.
        </p>
        <p>
          <b>list</b> · düğüm içinde en çok 12 satır: <code>rows</code>, isteğe bağlı <code>title</code>
          , <code>side</code> (right, left, below) ve birlikte geri alınan satırlar için <code>tx</code>{' '}
          ({'{'} from, to, label {'}'}). Satırlar İşaretler'deki Adım olayıyla ilerler:{' '}
          {Object.values(rowNames).join(', ')}.
        </p>
        <p>
          <b>camera</b> · <code>follow</code> açıkken kamera Odak olaylarını ve kod satırı
          bağlantılarını izler; <code>cut</code> geçişleri kesmeye çevirir. Hareketi azaltmayı seçen
          kullanıcıda geçişler her zaman kesmedir. Elle çekim için İşaretler'deki Kamera olayı
          kullanılır.
        </p>
        <p>
          Kesik bağlantı için <code>"blocked": true</code>, soluk düğüm için <code>"faded": true</code>.
          Dikey yerleşim verilmezse yatay akış yukarıdan aşağıya çevrilir.
        </p>
      </details>
      <footer>
        {scene.diagram && (
          <button
            onClick={() => {
              apply(undefined)
              close()
            }}
          >
            <RotateCcw /> Hazır ayara dön
          </button>
        )}
        <button onClick={() => write(JSON.stringify(sample(), null, 2))}>
          <Shapes /> Örnek · tüm parçalar
        </button>
        <button onClick={() => write(JSON.stringify(rush(), null, 2))}>
          <Zap /> Örnek · 1000 istek
        </button>
        <button onClick={() => write(JSON.stringify(zones(), null, 2))}>
          <Boxes /> Örnek · alanlar
        </button>
        <button
          onClick={() => {
            write(JSON.stringify(ledger(), null, 2))
            withSteps(true)
          }}
        >
          <ListChecks /> Örnek · transaction
        </button>
        <span className="grow" />
        <button onClick={close}>Vazgeç</button>
        <button
          className="primary"
          disabled={!!error || saved}
          onClick={() => {
            // The transaction example also brings its step events, unless the scene has marks.
            apply(diagram, steps && !scene.marks?.length ? ledgerMarks() : undefined)
            close()
          }}
        >
          Uygula
        </button>
      </footer>
    </Dialog>
  )
}
