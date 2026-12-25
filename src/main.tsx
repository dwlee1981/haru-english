import { useEffect, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { Course } from './CoursePage'
import { DictationSession, NoteSession, PairSession, ShadowSession, WeakSession, WordSession } from './Drills'
import { brands, course, lang, switchTo } from './lang'
import { Placement } from './Placement'
import { Notes, Practice, Words } from './DrillList'
import { Growth, Review } from './Progress'
import { go } from './route'
import { LessonSession, ReviewSession } from './Session'
import { Settings } from './Settings'
import { Sounds } from './Sounds'
import { load, useDoc, useSaveError } from './store'
import { startSync, useSync } from './sync'
import { Today } from './Today'
import { Icon } from './ui'
import './style.css'

const usePath = () => useSyncExternalStore(f => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, () => location.hash.replace(/^#/, '') || '/')

function App() {
  const path = usePath(), sync = useSync(), { settings } = useDoc()
  useEffect(() => { document.documentElement.toggleAttribute('data-nopinyin', !!settings.noPinyin) }, [settings.noPinyin])
  useEffect(() => { scrollTo(0, 0) }, [path])
  useEffect(() => { if (sync.phase === 'recover') go('/settings') }, [sync.phase])
  const [, page, arg] = path.split('/')
  // 하단 메뉴 없이 진행하는 화면
  switch (page) {
    case 'learn': return <LessonSession id={arg} />
    case 'practice': return <ReviewSession key={path} then={arg} />
    case 'placement': return <Placement />
    case 'note': return <NoteSession id={arg} />
    case 'word': return <WordSession id={arg} />
    case 'pair': return <PairSession id={arg} />
    case 'shadow': return <ShadowSession id={arg} />
    case 'dictation': return <DictationSession />
    case 'weak': return <WeakSession />
  }
  const pages: Record<string, () => React.ReactNode> = { course: Course, drills: Practice, notes: Notes, words: Words, sounds: Sounds, review: Review, growth: Growth, settings: Settings }
  const Page = pages[page] ?? Today, tab = ['notes', 'words', 'sounds'].includes(page) ? 'drills' : page ?? ''
  const tabs = [['/', 'today', '오늘'], ['/course', 'course', '과정'], ['/drills', 'drill', '연습'], ['/review', 'review', '복습'], ['/growth', 'growth', '성장']] as const
  return <div className="shell">
    <header className="top"><div className="switch" role="group" aria-label="과정 바꾸기">{brands.map(b => <button key={b.id} type="button" aria-label={b.brand} aria-pressed={b.id === lang} onClick={() => b.id === lang ? go('/') : switchTo(b.id)}><span>하루 </span>{b.brand.slice(3)}</button>)}</div>
      <nav aria-label="주 메뉴">{tabs.map(([to, icon, name]) => <a key={to} href={'#' + to} aria-current={'/' + tab === to ? 'page' : undefined}><Icon name={icon} /><span>{name}</span></a>)}</nav>
      <a className="round plain" href="#/settings" aria-label="설정" aria-current={page === 'settings' ? 'page' : undefined}><Icon name="gear" /></a></header>
    <main className="page"><SaveNotice /><Page key={page} /></main>
  </div>
}
const SaveNotice = () => useSaveError() ? <p role="alert" className="alert">이 브라우저에 기록을 저장할 수 없습니다. 사생활 보호 모드를 끄거나 저장 공간을 확인해 주세요. 학습은 할 수 있지만 닫으면 기록이 사라집니다.</p> : null

document.title = course.brand
await load()
createRoot(document.getElementById('root')!).render(<App />)
startSync()
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.error)
