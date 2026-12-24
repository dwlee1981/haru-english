import { useEffect, useRef, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { prefetch, unlock } from './audio'
import { addDays, dueCards, emptyTally, today, type Doc, type Skill } from './doc'
import { brands, course, lang, switchTo } from './lang'
import { inTrack, lessonById, lessons, phraseById, plan, weekOf, weeks } from './lessons'
import { go, LessonSession, Placement, ReviewSession } from './Session'
import { Pick, Settings } from './Settings'
import { Sounds } from './Sounds'
import { nextLesson, reviewCap, stepsOf } from './steps'
import { tracks, weekName, type Lesson, type Track, type Week } from './course'
import { load, setSettings, setTrack, totalOf, trackLessons, trackNow, useDoc, useSaveError } from './store'
import { startSync, useSync } from './sync'
import { Face, Icon, minutes, Say, Sound } from './ui'
import './style.css'

const guide = lang === 'ja' ? '글자와 발음 길잡이' : '발음 길잡이'
const usePath = () => useSyncExternalStore(f => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, () => location.hash.replace(/^#/, '') || '/')

function App() {
  const path = usePath(), sync = useSync(), { settings } = useDoc()
  useEffect(() => { document.documentElement.toggleAttribute('data-nopinyin', !!settings.noPinyin) }, [settings.noPinyin])
  useEffect(() => { scrollTo(0, 0) }, [path])
  useEffect(() => { if (sync.phase === 'recover') go('/settings') }, [sync.phase])
  const [, page, arg] = path.split('/')
  if (page === 'learn') return <LessonSession id={arg} />
  if (page === 'practice') return <ReviewSession key={path} then={arg} />
  if (page === 'placement') return <Placement />
  const tabs = [['/', 'today', '오늘'], ['/course', 'course', '과정'], ['/review', 'review', '복습'], ['/growth', 'growth', '성장']] as const
  return <div className="shell">
    <header className="top"><div className="switch" role="group" aria-label="과정 바꾸기">{brands.map(b => <button key={b.id} type="button" aria-label={b.brand} aria-pressed={b.id === lang} onClick={() => b.id === lang ? go('/') : switchTo(b.id)}><span>하루 </span>{b.brand.slice(3)}</button>)}</div>
      <nav aria-label="주 메뉴">{tabs.map(([to, icon, name]) => <a key={to} href={'#' + to} aria-current={'/' + (page ?? '') === to ? 'page' : undefined}><Icon name={icon} /><span>{name}</span></a>)}</nav>
      <a className="round plain" href="#/settings" aria-label="설정" aria-current={page === 'settings' ? 'page' : undefined}><Icon name="gear" /></a></header>
    <main className="page">{<SaveNotice />}{page === 'course' ? <Course /> : page === 'review' ? <Review /> : page === 'growth' ? <Growth /> : page === 'settings' ? <Settings /> : page === 'sounds' && lang !== 'en' ? <Sounds /> : <Today />}</main>
  </div>
}
const SaveNotice = () => useSaveError() ? <p role="alert" className="alert">이 브라우저에 기록을 저장할 수 없습니다. 사생활 보호 모드를 끄거나 저장 공간을 확인해 주세요. 학습은 할 수 있지만 닫으면 기록이 사라집니다.</p> : null

/** 두 친구가 그 수업의 한마디를 나누는 그림 */
function Art({ lesson }: { lesson?: Lesson }) {
  const line = lesson?.lines.flatMap(l => l.en.split(/(?<=[.!?]) |(?<=[。？！])(?!」)/).filter(en => en.length > (lang === 'en' ? 4 : 2)).map(en => ({ who: l.who, en })))
    .reduce((a, b) => b.en.length < a.en.length ? b : a) ?? { who: 'A' as const, en: course.hello }
  return <div className="art" aria-hidden="true"><span className={'say ' + line.who.toLowerCase()} lang={course.html}>{line.en}</span><Face who="A" talk={line.who === 'A'} /><Face who="B" talk={line.who === 'B'} /></div>
}

function Today() {
  const doc = useDoc()
  const track = trackNow(doc), at = tracks.findIndex(([t]) => t === track), next = nextLesson(doc, trackLessons(track)), due = dueCards(doc).filter(id => phraseById.has(id)).length
  const spent = totalOf(doc, today()).s, goal = doc.settings.goal * 60
  const isNew = !lessons.some(l => doc.lessons[l.id]) && !doc.settings[course.start] && track === 'year'
  useEffect(() => { if (next) { const t = setTimeout(() => void prefetch(next), 600); return () => clearTimeout(t) } }, [next?.id])
  if (isNew) return <div className="welcome"><Art />
    <h1>하루 20분,<br />바로 쓰는 {course.name}</h1>
    <p>듣고, 떠올리고, 직접 말해 봅니다. 배운 표현은 잊을 즈음 다시 물어볼게요.</p>
    <div className="choices"><button type="button" className="primary" onClick={() => { unlock(); setSettings({ [course.start]: course.first }); go('/learn/' + course.first) }}>처음부터 시작하기</button>
      <button type="button" onClick={() => go('/placement')}>내 수준에 맞춰 시작하기 (1~7분)</button>
      <button type="button" onClick={() => go('/course')}>초급·중급·고급에서 고르기</button></div>
    {lang !== 'en' && <p className="hint">{lang === 'zh' ? '성조와 병음이' : '히라가나가'} 처음이라면 <a href="#/sounds">{guide}</a>를 먼저 들어 보세요.</p>}
    <p className="hint">이미 계정이 있다면 <a href="#/settings">설정에서 로그인</a>하세요.</p>
  </div>
  const count = Math.min(due, reviewCap(doc.settings.goal))
  const step = next ? doc.lessons[next.id]?.step ?? 0 : 0
  return <div className="today">
    <section className="hero"><Art lesson={next} /><div className="words">
      {next ? <><p className="crumb">{weekName(next.week)} {next.day}일 · {weekOf.get(next.week)!.title}</p><h1>{next.title}</h1><p>{next.scene}</p>
        {step > 0 && <p className="progress">{stepsOf(next, lessons).length}단계 중 {step}단계까지 했어요</p>}</>
        : <><h1>{track === 'year' ? `준비된 ${weeks.length}주` : tracks[at][1]} 과정을 모두 마쳤어요</h1><p>복습으로 표현을 유지하고, 과정에서 다시 해 보고 싶은 수업을 골라 보세요.</p></>}
      <div className="choices">
        {count > 0 && <button type="button" className="primary" onClick={() => { unlock(); go('/practice' + (next ? '/' + next.id : '')) }}>복습 {count}개로 몸풀기</button>}
        {next && <button type="button" className={count ? '' : 'primary'} onClick={() => { unlock(); go('/learn/' + next.id) }}>{step ? '이어서 하기' : count ? '바로 수업 하기' : '수업 시작하기'}</button>}
        {!next && at > 0 && at < 3 && <button type="button" className={count ? '' : 'primary'} onClick={() => setTrack(tracks[at + 1][0])}>{tracks[at + 1][1]} 과정으로 넘어가기</button>}
        {!next && !count && <a className="button" href="#/course">과정 보기</a>}
      </div>
    </div></section>
    <aside>
      <section><h2>오늘 학습</h2><p className="big-number">{minutes(spent)} <small>/ 목표 {doc.settings.goal}분</small></p>
        <span className="track" aria-hidden="true"><i style={{ width: Math.min(100, 100 * spent / goal) + '%' }} /></span></section>
      <Days doc={doc} />
    </aside>
  </div>
}
function Days({ doc }: { doc: Doc }) {
  const list = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6))
  const n = list.filter(d => totalOf(doc, d).s >= 60).length
  return <section><h2>최근 7일</h2><ol className="days">{list.map(d => {
    const s = totalOf(doc, d).s, name = '일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()]
    return <li key={d} data-on={s >= 60 || undefined}><i>{s >= 60 && <Icon name="check" />}</i><span>{d === today() ? '오늘' : name}</span><span className="sr">{minutes(s)}</span></li>
  })}</ol><p className="hint">{n ? `${n}일 학습했어요. 쉰 날의 분량이 밀려 쌓이지는 않아요.` : '짧게라도 한 번 해 볼까요?'}</p></section>
}

const about: Record<Track, string> = {
  year: '생활, 업무, 여행 같은 상황을 따라 일 년 동안 배웁니다.',
  low: '처음 배우는 분께 맞아요. 기본 문장을 두 단계로 익힙니다.',
  mid: '짧은 문장은 말할 수 있는 분께 맞아요. 경험, 조건, 이유를 이어 말합니다.',
  high: '일상 대화가 편한 분께 맞아요. 뉘앙스와 논리를 다듬습니다.'
}
function Course() {
  const doc = useDoc(), track = trackNow(doc), list = inTrack(track), current = nextLesson(doc, trackLessons(track)), here = useRef<HTMLDetailsElement>(null)
  const units = [...new Set(list.map(w => w.unit))], name = tracks.find(([t]) => t === track)![1]
  const count = (w: Week) => w.lessons.filter(l => doc.lessons[l.id]?.done).length
  return <><h1>{name} 과정</h1><Pick label="배울 과정" value={track} options={tracks} onChange={setTrack} />
    <p>{about[track]} {track === 'year' && weeks.length < plan.length && `1~${weeks.length}주 수업을 바로 할 수 있어요. `}순서와 상관없이 골라도 됩니다.</p>
    <p className="hint">고른 과정이 오늘 화면에 나와요. 진도는 과정마다 따로 남고, 복습은 함께 모아 드려요.</p>
    {lang !== 'en' && <p><a className="button" href="#/sounds">{guide}</a></p>}
    {track === 'year' && current && current.week > 4 && <button type="button" onClick={() => { here.current?.scrollIntoView({ block: 'center' }); here.current?.querySelector('summary')?.focus({ preventScroll: true }) }}>지금 배우는 {current.week}주로 가기</button>}
    {units.map((unit, u) => <div key={unit}><h2 className="unit">{unit}</h2><div className="course">
      {list.filter(w => w.unit === unit).map(w => <details key={w.week} ref={w.week === current?.week ? here : undefined} open={w.week === (current?.week ?? list[0].week)} className="week" data-hue={u % 4}><summary><span><small>{weekName(w.week)}</small><b>{w.title}</b></span><em>{count(w)}/7</em></summary>
        <p>{w.about}</p><ol>{w.lessons.map(l => <li key={l.id}><a href={'#/learn/' + l.id} onClick={unlock} aria-current={l.id === current?.id ? 'step' : undefined}><i>{doc.lessons[l.id]?.done ? <Icon name="check" /> : l.day}</i><span>{l.title}</span>{l.id === current?.id && <small>다음 수업</small>}{doc.lessons[l.id]?.done && <span className="sr">완료</span>}</a></li>)}</ol></details>)}</div></div>)}
    {track === 'year' && weeks.length < plan.length && <><h2>앞으로 배울 내용</h2><ul className="future">{plan.slice(weeks.length).map(p => <li key={p.week}><small>{p.week}주 · {p.unit}</small><b>{p.goal}</b><span>{p.output}</span></li>)}</ul></>}</>
}

function Review() {
  const doc = useDoc(), date = today()
  const known = Object.entries(doc.cards).filter(([id]) => phraseById.has(id)).sort(([, a], [, b]) => a.due.localeCompare(b.due))
  const due = known.filter(([, c]) => c.due <= date).length
  const when = (d: string) => d <= date ? '오늘' : d === addDays(date, 1) ? '내일' : `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`
  return <><h1>복습</h1>
    {known.length ? <><p>{due ? `오늘 떠올려 볼 표현이 ${due}개 있어요.` : '오늘 복습은 모두 끝났어요.'}</p>
      {due > 0 && <div className="choices"><button type="button" className="primary" onClick={() => { unlock(); go('/practice') }}>복습 {Math.min(due, reviewCap(doc.settings.goal))}개 시작</button></div>}
      <h2>배운 표현 {known.length}개</h2>
      <ul className="learned">{known.map(([id, c]) => { const p = phraseById.get(id)!; return <li key={id}><Sound voice="m" text={p.en} label={p.en + ' 듣기'} /><span><b lang={course.html}><Say text={p.en} /></b><small>{p.ko}</small></span><em data-due={c.due <= date || undefined}>{when(c.due)}</em></li> })}</ul></>
      : <><p>수업에서 배운 표현이 여기에 모여요. 다음 날부터 3일, 7일, 14일 간격으로 다시 물어봅니다.</p><div className="choices"><button type="button" className="primary" onClick={() => go('/')}>오늘 수업 보러 가기</button></div></>}</>
}

const areas: [Skill, string, string][] = [['L', '듣기', '대본 없이 듣고 첫 선택으로 채점'], ['R', '읽기', '첫 선택으로 채점'], ['S', '말하기', '음성 인식 또는 스스로 평가'], ['W', '쓰기', '자동 비교와 스스로 점검']]
function Growth() {
  const doc = useDoc()
  const sum = emptyTally()
  for (let i = 0; i < 28; i++) { const t = totalOf(doc, addDays(today(), -i)); sum.s += t.s; for (const [k] of areas) { sum[k][0] += t[k][0]; sum[k][1] += t[k][1] } }
  const enough = areas.filter(([k]) => sum[k][1] >= 3), weak = enough.sort((a, b) => sum[a[0]][0] / sum[a[0]][1] - sum[b[0]][0] / sum[b[0]][1])[0]
  const tip: Record<Skill, string> = { L: '듣기 단계에서 대본을 열기 전에 한 번 더 들어 보세요.', R: '4일째와 7일째 수업의 읽기 글을 소리 내어 다시 읽어 보세요.', S: '역할극에서 예시를 보기 전에 끝까지 말해 보세요.', W: '복습할 때 답하는 방법을 ‘쓰기’로 바꿔 보세요.' }
  const cards = Object.entries(doc.cards).filter(([id]) => phraseById.has(id)).map(([, c]) => c)
  const done = Object.entries(doc.lessons).filter(([id, l]) => l.done && lessonById.has(id)).length
  return <><h1>성장</h1>
    <dl className="totals"><div><dt>마친 수업</dt><dd>{done}</dd></div><div><dt>배운 표현</dt><dd>{cards.length}</dd></div><div><dt>오래 기억한 표현</dt><dd>{cards.filter(c => c.streak >= 3).length}</dd></div></dl>
    <h2>최근 4주, 영역별 성공률</h2>
    <ul className="areas">{areas.map(([k, name, how]) => { const [ok, n] = sum[k]; return <li key={k}><div><b>{name}</b><small>{how}</small></div>{n ? <><span className="track" aria-hidden="true"><i style={{ width: 100 * ok / n + '%' }} /></span><em>{n}번 중 {ok}번</em></> : <em>아직 측정 전</em>}</li> })}</ul>
    {weak && sum[weak[0]][0] < sum[weak[0]][1] && <p className="note"><b>다음에 해 볼 것</b> {tip[weak[0]]}</p>}
    <p className="hint">연습 기록을 모은 값이며 공인 등급이 아닙니다.</p><Days doc={doc} /></>
}

document.title = course.brand
await load()
createRoot(document.getElementById('root')!).render(<App />)
startSync()
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.error)
