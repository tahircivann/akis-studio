import { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Clapperboard, FolderClosed, GraduationCap, Settings } from 'lucide-react'
import { type Project, checkProject, demoName, lessons, makeProject } from './model'
import { all, save, erase } from './storage'
import { Editor } from './editor'
import {
  Interview,
  NewProject,
  Projects,
  SettingsPanel,
  ExportPanel,
  type Settings as Preferences,
} from './sections'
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
  const revision = useRef(0)
  const p = projects.find((p) => p.id === id) ?? projects[0]
  function select(p: Project) {
    pick(p.id)
    localStorage.setItem('akis-current', p.id)
  }
  function change(project: Project) {
    const next = { ...project, updated: Date.now() }
    list((prev) => [next, ...prev.filter((p) => p.id !== next.id)])
    const curr = ++revision.current
    status('Kaydediliyor…')
    save(next).then(
      () => {
        if (revision.current === curr) status('Kaydedildi')
      },
      () => status('Kaydedilemedi'),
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
    if (warning) return alert(warning)
    localStorage.setItem('akis-quick-' + next.id, '1')
    open(next)
  }
  function open(p: Project) {
    if (!projects.includes(p)) change(p)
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
      if (locked || saved !== 'Kaydedildi' || panel === 'export') {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', before)
    return () => window.removeEventListener('beforeunload', before)
  }, [locked, saved, panel])
  const create = () => set('new'),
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
                disabled={locked}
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
            disabled={locked}
            onClick={() => set('settings')}
          >
            <Settings />
          </button>
        </div>
      </div>
      <main className="wrap">
        {page === 0 && p && (
          <Editor
            vertical={vertical}
            setVertical={setVertical}
            key={p.id}
            p={p}
            change={change}
            quickStart={quickStart}
            create={create}
            saved={saved}
            settings={settings}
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
        <NewProject quickStart={quickStart} settings={settings} open={open} close={close} />
      )}
      {panel === 'export' && (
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
