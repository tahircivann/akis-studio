import { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Clapperboard, FolderClosed, GraduationCap, Settings } from 'lucide-react'
import { type Project, checkProject, demoName, lessons, makeProject } from './model'
import { Recovery } from './recovery'
import type { Take } from './recording'
import { all, save, erase, finishSession } from './storage'
import { Editor } from './editor'
import {
  Interview,
  NewProject,
  Projects,
  SettingsPanel,
  ExportPanel,
  type Settings as Preferences,
} from './sections'
import { preferredTheme } from './stylepanel'
import './style.css'

const tabs = [
  ['Stüdyo', Clapperboard],
  ['Projelerim', FolderClosed],
  ['Mülakat', GraduationCap],
] as const
function App() {
  const [projects, list] = useState<Project[]>([]),
    [id, pick] = useState(''),
    [page, go] = useState(0),
    [panel, set] = useState('')
  const [saved, status] = useState('Kaydedildi'),
    [loading, load] = useState(true),
    [locked, lock] = useState(false)
  const [settings, config] = useState<Preferences>(
    () =>
      JSON.parse(localStorage.getItem('akis-config') || 'null') || {
        model: 'qwen3:4b',
        extra: '',
        budget: 10000,
      },
  )
  const [vertical, setVertical] = useState(false)
  const [take, setTake] = useState<Take | null>(null)
  const [draft, setDraft] = useState<Project | null>(null)
  const revision = useRef(0)
  const committed = projects.find((p) => p.id === id) ?? projects[0]
  const p = draft ?? committed
  const rollback = draft
    ? () => {
        setDraft(null)
        if (!checkProject(committed, settings.extra)) change(committed)
        else status('Kaydedildi')
      }
    : undefined
  function select(p: Project) {
    pick(p.id)
    localStorage.setItem('akis-current', p.id)
  }
  function remember(next: Project) {
    list((prev) => [next, ...prev.filter((p) => p.id !== next.id)])
  }
  async function commitVoice(project: Project, session?: string) {
    const next = { ...project, updated: Date.now() }
    const prev = saved
    ++revision.current
    status('Kaydediliyor…')
    try {
      if (session) await finishSession(session, { project: next, extra: settings.extra })
      else await save(next, settings.extra)
      remember(next)
      status('Kaydedildi')
    } catch (e) {
      status(prev === 'Kaydediliyor…' ? 'Kaydedilemedi' : prev)
      throw e
    }
  }
  function change(project: Project) {
    const next = { ...project, updated: Date.now() }
    const curr = ++revision.current
    if (checkProject(next, settings.extra)) {
      if (page === 0) setDraft(next)
      else {
        alert('Kayıt bekliyor. Önce projedeki gizlilik uyarısını gider.')
        return
      }
      status('Kayıt bekliyor')
      return
    }
    setDraft(null)
    remember(next)
    status('Kaydediliyor…')
    save(next, settings.extra).then(
      () => {
        if (revision.current === curr) status('Kaydedildi')
      },
      () => {
        if (revision.current === curr) status('Kaydedilemedi')
      },
    )
  }
  function quickStart(blank: boolean) {
    const next = blank
      ? makeProject('Yeni video ' + (projects.length + 1), {
          scenes: [{ title: 'Giriş', kind: 'flow', seconds: 12, notes: '' }],
          cards: [],
        })
      : makeProject(demoName, lessons[demoName])
    const warning = checkProject(next, settings.extra)
    if (warning) {
      if (!projects.length) go(1)
      return alert(warning)
    }
    localStorage.setItem('akis-quick-' + next.id, '1')
    open(next)
  }
  function open(p: Project) {
    if (!projects.includes(p)) change(p.theme ? p : { ...p, theme: preferredTheme() })
    select(p)
    set('')
    go(0)
  }
  function remove(project: Project) {
    erase(project.id)
      .then(() => {
        const remaining = projects.filter((pr) => pr.id !== project.id)
        localStorage.removeItem('akis-scene-' + project.id)
        localStorage.removeItem('akis-quick-' + project.id)
        list(remaining)
        if (remaining.length && p.id === project.id) select(remaining[0])
        if (!remaining.length) go(1)
      })
      .catch(() => alert('Tarayıcıdan silinemedi.'))
  }
  useEffect(() => {
    all()
      .then((ps) => {
        ps.sort((a, b) => b.updated - a.updated)
        if (ps.length) {
          list(ps)
          pick(localStorage.getItem('akis-current') || ps[0].id)
        } else if (localStorage.getItem('akis-current')) go(1)
        else quickStart(false)
      })
      .catch(() => {
        quickStart(false)
        status('Kaydedilemedi')
      })
      .finally(() => load(false))
  }, [])
  useEffect(() => {
    function before(e: BeforeUnloadEvent) {
      if (locked || take || saved !== 'Kaydedildi' || panel === 'export') {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', before)
    return () => window.removeEventListener('beforeunload', before)
  }, [locked, take, saved, panel])
  const create = () => {
      if (!draft) set('new')
    },
    close = () => set('')
  if (loading) return null
  return (
    <>
      <div className="top">
        <div className="wrap">
          <div className="brand">
            <img src="./mark.svg" alt="" />
            Akış Studio
          </div>
          <nav>
            {tabs.map(([text, Icon], i) => (
              <button
                key={text}
                disabled={locked || !!draft}
                onClick={() => (!p && i !== 1 ? create() : go(i))}
                className={page === i ? 'active' : ''}
              >
                <Icon />
                {text}
              </button>
            ))}
          </nav>
          <div className="local" title="Veriler bu tarayıcıya kaydedilir">
            <i />
            Yerel mod
          </div>
          <button
            className="icon gear"
            title="Ayarlar"
            disabled={locked || !!draft}
            onClick={() => set('settings')}
          >
            <Settings />
          </button>
        </div>
      </div>
      <main className="wrap">
        <Recovery
          take={take}
          extra={settings.extra}
          locked={locked || !!draft}
          clear={() => setTake(null)}
          open={(project) => {
            remember(project)
            select(project)
            go(0)
            status('Kaydedildi')
          }}
        />
        {page === 0 && p && (
          <Editor
            vertical={vertical}
            setVertical={setVertical}
            key={p.id}
            p={p}
            change={change}
            commitVoice={commitVoice}
            rescue={setTake}
            quickStart={quickStart}
            create={create}
            saved={saved}
            rollback={rollback}
            settings={settings}
            blockNames={(names) => {
              // Names a document draft replaced stay blocked, as if typed in the settings.
              const have = settings.extra.split(/[,\n]/).map((n) => n.trim())
              const add = names.filter((n) => !have.includes(n))
              if (!add.length) return
              const v = {
                ...settings,
                extra: [settings.extra.trim(), ...add].filter(Boolean).join('\n'),
              }
              config(v)
              localStorage.setItem('akis-config', JSON.stringify(v))
            }}
            publish={() => set('export')}
            lock={lock}
          />
        )}
        {page === 1 && (
          <Projects
            projects={projects}
            open={open}
            create={create}
            remove={remove}
            settings={settings}
          />
        )}
        {page === 2 && p && (
          <Interview
            settings={settings}
            key={p.id}
            p={p}
            change={change}
            select={select}
            projects={projects}
          />
        )}
      </main>
      {panel === 'settings' && (
        <SettingsPanel
          settings={settings}
          apply={(v) => {
            config(v)
            localStorage.setItem('akis-config', JSON.stringify(v))
          }}
          close={close}
        />
      )}
      {panel === 'new' && (
        <NewProject
          last={committed}
          quickStart={quickStart}
          settings={settings}
          open={open}
          close={close}
        />
      )}
      {panel === 'export' && !draft && (
        <ExportPanel project={p} initialVertical={vertical} close={close} settings={settings} />
      )}
    </>
  )
}
Promise.all([
  document.fonts.load('700 45px Manrope', 'İsteğin'),
  document.fonts.load('600 33px Inter', 'İstemci'),
  document.fonts.load('500 36px Mono'),
]).finally(() => createRoot(document.getElementById('root')!).render(<App />))
