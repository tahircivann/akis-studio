import { useMemo, useState } from 'react'
import { TriangleAlert, Check, Download, Smartphone, Tv, Info } from 'lucide-react'
import { type Project, checkProject, styled, duration, clock } from './model'
import { toYaml, fromYaml, sceneAt } from './yaml'
import { audit } from './readability'
import { download } from './storage'
import { Dialog, Art } from './ui'
import { DocDraft } from './docdraft'

// The whole project as one YAML text. Nothing changes until it is valid and applied.
export function YamlPanel({
  project,
  extra,
  model = '',
  close,
  apply,
}: {
  project: Project
  extra: string
  model?: string
  close: () => void
  apply: (p: Project, blocked: string[]) => void
}) {
  const start = useMemo(() => toYaml(project), [project])
  const [draft, write] = useState(start.text)
  const [cursor, move] = useState(0)
  // Names a document draft replaced: they must not come back through the YAML either.
  const [blocked, block] = useState<string[]>([])
  const result = useMemo(
    () => fromYaml(draft, start.media, { keep: project }),
    [draft, start.media, project],
  )
  const next = result.ok ? { ...result.project, updated: Date.now() } : null
  const leak = next ? checkProject(next, [extra, ...blocked].join('\n')) : ''
  const findings = next ? audit(styled(next, next.scenes)) : []
  const at = next ? Math.min(sceneAt(draft, cursor), next.scenes.length - 1) : 0
  const shown = next && styled(next, next.scenes)[at]
  const events = next ? next.scenes.reduce((n, s) => n + (s.marks?.length ?? 0), 0) : 0
  const goto = (line: number, el: HTMLTextAreaElement | null) => {
    if (!el) return
    const pos =
      draft
        .split('\n')
        .slice(0, line - 1)
        .join('\n').length + (line > 1 ? 1 : 0)
    el.focus()
    el.setSelectionRange(pos, pos)
  }
  return (
    <Dialog title={'YAML · ' + project.name} close={close} wide>
      <p>
        Projenin tamamı tek dosyada: sahneler, diyagram, alanlar, trafik, olaylar, kod, altyazılar ve
        kartlar. Ses ve demo kayıtları adla gösterilir ve yerinde kalır. Geçersiz metin uygulanmaz.
      </p>
      <DocDraft
        extra={extra}
        model={model}
        done={(text, names) => {
          write(text)
          block(names)
        }}
      />
      <div className="diagramEdit">
        <label>
          Proje · YAML
          <textarea
            id="yamlText"
            className="mono"
            spellCheck={false}
            rows={24}
            value={draft}
            onChange={(e) => {
              write(e.target.value)
              move(e.target.selectionStart)
            }}
            onSelect={(e) => move(e.currentTarget.selectionStart)}
          />
        </label>
        {shown && (
          <div className="devices">
            <figure>
              <figcaption>
                <Tv /> Sahne {at + 1} · 16:9
              </figcaption>
              <div className="device tv">
                <Art scene={shown} index={at} t={Math.min(2, shown.seconds / 2)} />
              </div>
            </figure>
            <figure>
              <figcaption>
                <Smartphone /> 9:16
              </figcaption>
              <div className="device phone">
                <Art vertical scene={shown} index={at} t={Math.min(2, shown.seconds / 2)} />
              </div>
            </figure>
          </div>
        )}
      </div>
      {!result.ok ? (
        <div className="warn" role="alert">
          <TriangleAlert />
          <ul className="yamlIssues">
            {result.issues.slice(0, 6).map((i, k) => (
              <li key={k}>
                <button
                  className="link"
                  onClick={() =>
                    goto(i.line, document.getElementById('yamlText') as HTMLTextAreaElement)
                  }
                >
                  {i.line}. satır
                </button>{' '}
                · {i.text}
              </li>
            ))}
            {result.issues.length > 6 && <li>ve {result.issues.length - 6} sorun daha</li>}
          </ul>
        </div>
      ) : leak ? (
        <p className="warn" role="alert">
          <TriangleAlert /> {leak}
        </p>
      ) : (
        <p className="mint">
          <Check /> {next!.scenes.length} sahne · {clock(duration(next!.scenes))} · {events} olay
          {findings.length ? ' · ' + findings.length + ' okunurluk bulgusu' : ''}
        </p>
      )}
      {result.ok && result.missing.length > 0 && (
        <p className="warn">
          <Info /> Bulunamayan kayıtlar çıkarılacak: {result.missing.join(', ')}
        </p>
      )}
      <details>
        <summary>Kısa yazımlar</summary>
        <p>
          Olaylar: <code>{'{ t: 1, focus: düğüm }'}</code> · <code>{'{ t: 2, send: a -> b }'}</code> ·{' '}
          <code>{'{ t: 3, state: düğüm, is: ok }'}</code> ·{' '}
          <code>{'{ t: 4, note: düğüm, text: Not }'}</code> ·{' '}
          <code>{'{ t: 5, count: Satır, value: 10 }'}</code> · istek senaryosu için{' '}
          <code>{'{ t: 0, type: request }'}</code>. Kimlikler kendiliğinden üretilir.
        </p>
        <p>
          Diyagram: bağlantı <code>a -&gt; b</code> diye yazılabilir. Düğümde <code>item</code>,{' '}
          <code>hue</code> ve <code>scale</code> verilmezse rack, blue ve 0.6 kullanılır.
        </p>
      </details>
      <footer>
        <button
          onClick={() => download(new Blob([draft], { type: 'text/yaml' }), project.name + '.yaml')}
          disabled={!!leak || !result.ok}
        >
          <Download /> YAML indir
        </button>
        <span className="grow" />
        <button onClick={close}>Vazgeç</button>
        <button
          className="primary"
          disabled={!next || !!leak || draft === start.text}
          onClick={() => {
            apply(next!, blocked)
            close()
          }}
        >
          Uygula
        </button>
      </footer>
    </Dialog>
  )
}
