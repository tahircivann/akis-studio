import { useRef, useState } from 'react'
import { FileText, Sparkles, Square } from 'lucide-react'
import {
  anonymize,
  draftFromOutline,
  findNames,
  genericNames,
  parseDoc,
  report,
  toDraftYaml,
  type SceneLook,
} from './outline'
import { improveSection, installed, pickModel, suggestNames, type Cache } from './local'

const onThisComputer = () => ['localhost', '127.0.0.1'].includes(location.hostname)
// Answers are kept for this browser session, so trying again costs nothing.
const cache: Cache = {
  get: (k) => JSON.parse(sessionStorage.getItem('akis-look-' + k) || 'null') ?? undefined,
  set: (k, v) => sessionStorage.setItem('akis-look-' + k, JSON.stringify(v)),
}

// A document → a draft in the YAML editor. Without a model it uses the document's structure;
// on localhost a local Ollama model may rewrite each section's narration and parts.
export function DocDraft({
  extra,
  model,
  done,
}: {
  extra: string
  model: string
  done: (yaml: string, blocked: string[]) => void
}) {
  const [doc, setDoc] = useState('')
  const [keep, setKeep] = useState('')
  const [names, setNames] = useState<[string, string][]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const stop = useRef<AbortController | null>(null)
  const make = async (useModel: boolean) => {
    const kept = keep
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const found = findNames(doc, kept).map((n) => n.name)
    let map = genericNames(found)
    const outline0 = parseDoc(anonymize(doc, map))
    if (!outline0.sections.length) {
      setStatus('Belgede bölüm yok: başlıklar (## Başlık) ekle.')
      return
    }
    const looks: (SceneLook | undefined)[] = []
    let line = ''
    let outline = outline0
    if (useModel) {
      setBusy(true)
      const abort = new AbortController()
      stop.current = abort
      try {
        const names = await installed()
        const chosen = pickModel(names, model) ?? pickModel(names)
        if (!chosen) throw Error('Kurulu yerel model yok. Örnek: ollama pull qwen3:4b')
        const ask = { model: chosen, extra, signal: abort.signal, cache }
        if (found.length) {
          map = await suggestNames(found, map, ask)
          outline = parseDoc(anonymize(doc, map))
        }
        let tokens = 0
        let fixed = 0
        let plain = 0
        for (const [i, s] of outline.sections.slice(0, 12).entries()) {
          setStatus(chosen + ' · ' + (i + 1) + '/' + outline.sections.length + ' · ' + s.title)
          const r = await improveSection(outline.title, s, ask)
          looks[i] = r.look ?? undefined
          tokens += r.usage.input + r.usage.output
          if (r.usage.repaired && r.look) fixed++
          if (!r.look) plain++
        }
        line =
          chosen +
          ' · ' +
          tokens +
          ' token' +
          (fixed ? ' · ' + fixed + ' yanıt düzeltildi' : '') +
          (plain ? ' · ' + plain + ' bölüm belgeden' : '')
      } catch (e) {
        line =
          (abort.signal.aborted ? 'Durduruldu' : (e as Error).message || 'Ollama yanıt vermedi') +
          ' · modelsiz taslak'
        looks.length = 0
      } finally {
        setBusy(false)
        stop.current = null
      }
    }
    const draft = draftFromOutline(outline, looks)
    const r = report(outline, draft)
    setNames([...map])
    setStatus(
      [
        r.sections +
          ' bölüm · ' +
          r.commands +
          ' komut · ' +
          r.steps +
          ' adım · ' +
          r.warnings +
          ' uyarı',
        r.pace === 'short'
          ? 'hedef 3-5 dakika için kısa'
          : r.pace === 'long'
            ? 'hedef 3-5 dakika için uzun'
            : 'süre hedefte',
        line,
      ]
        .filter(Boolean)
        .join(' · '),
    )
    done(toDraftYaml(draft, '# Belgeden taslak\n'), [...map.keys()])
  }
  return (
    <details className="docDraft">
      <summary>
        <FileText /> Belgeden taslak
      </summary>
      <p>
        Markdown bir runbook ya da not yapıştır: başlıklar sahne, komut blokları terminal, listeler
        adım, uyarılar not olur. Kod gibi görünen iç adlar genel adlarla değiştirilir. Taslak aşağıdaki
        YAML'ın yerine geçer, uygulamadan önce bakabilirsin.
      </p>
      <textarea
        aria-label="Belge (Markdown)"
        className="mono compact"
        rows={8}
        spellCheck={false}
        value={doc}
        placeholder={'# Başlık\n\n## Önce kuru çalıştır\n\n```bash\n$ temizle --kuru\n```'}
        onChange={(e) => setDoc(e.target.value)}
      />
      <label>
        Korunacak genel terimler
        <input
          value={keep}
          onChange={(e) => setKeep(e.target.value)}
          placeholder="ör. dry-run, json_path"
        />
      </label>
      <div className="row">
        <button disabled={!doc.trim() || busy} onClick={() => make(false)}>
          <FileText /> Taslağa çevir
        </button>
        {onThisComputer() &&
          (busy ? (
            <button onClick={() => stop.current?.abort()}>
              <Square /> Durdur
            </button>
          ) : (
            <button disabled={!doc.trim()} onClick={() => make(true)} title="Ollama, bu bilgisayarda">
              <Sparkles /> Yerel modelle yaz
            </button>
          ))}
      </div>
      {status && <p role="status">{status}</p>}
      {names.length > 0 && (
        <p className="small">
          Değiştirilen adlar:{' '}
          {names.map(([a, b]) => (
            <span key={a}>
              <code>{a}</code> → <code>{b}</code>{' '}
            </span>
          ))}
        </p>
      )}
    </details>
  )
}
