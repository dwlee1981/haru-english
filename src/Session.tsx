import { useEffect, useRef, useState } from 'react'
import { unlock } from './audio'
import { trackOf, weekName, type Lesson } from './course'
import { dueCards, learn, review, today, type Result } from './doc'
import { course, lang } from './lang'
import { prefix } from './course'
import { lessonById, lessons, phraseById, weeks } from './lessons'
import { nextLesson, reviewCap, stepsOf, type Step } from './steps'
import { Learn, Listen, Mission, Player, Read, Recall, Role, useTalk } from './steps-ui'
import { getDoc, setSettings, setTrack, tally, totalOf, trackLessons, update, useDoc } from './store'
import { Choice, Face, Icon, minutes, Next, Say, Sound } from './ui'

export const go = (path: string) => { location.hash = path }

/** 화면을 보고 조작하는 동안만 센다. 90초간 조작이 없거나 화면을 가리면 멈춘다. */
export function useClock() {
  useEffect(() => {
    let pending = 0, last = Date.now(), previous = performance.now()
    const touch = () => { last = Date.now() }
    const flush = () => { const n = Math.floor(pending); if (n) { pending -= n; tally(t => { t.s += n }) } }
    const timer = setInterval(() => {
      const now = performance.now(), gap = (now - previous) / 1000
      previous = now
      if (!document.hidden && Date.now() - last < 90000) pending += Math.min(gap, 2)
      if (pending >= 5) flush()
    }, 1000)
    const hide = () => { if (document.hidden) flush(); else { previous = performance.now(); touch() } }
    const events = ['pointerdown', 'keydown', 'scroll'] as const
    events.forEach(e => addEventListener(e, touch, { passive: true, capture: true }))
    document.addEventListener('visibilitychange', hide); addEventListener('pagehide', flush)
    return () => {
      clearInterval(timer); flush()
      events.forEach(e => removeEventListener(e, touch, { capture: true }))
      document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', flush)
    }
  }, [])
}

type Tone = 'sky' | 'sun' | 'pink' | 'mint'
/** 단계의 성격을 바탕색으로 보여 준다: 듣기·역할극 하늘, 새 표현 노랑, 떠올리기 분홍, 읽기·과제 연두 */
const tones: Record<Step['kind'], Tone> = { listen: 'sky', learn: 'sun', recall: 'pink', role: 'sky', read: 'mint', mission: 'mint' }
function Ground({ tone, children, ...rest }: { tone: Tone; children: React.ReactNode; onPointerDown?: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { // 휴대폰 상태 표시줄도 같은 색으로
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')], before = metas.map(m => m.content)
    const color = getComputedStyle(ref.current!).backgroundColor
    metas.forEach(m => { m.content = color })
    return () => metas.forEach((m, i) => { m.content = before[i] })
  }, [tone])
  return <div ref={ref} className="session" data-tone={tone} {...rest}>{children}</div>
}
const Cheer = () => <div className="cheer"><Face who="A" talk /><Face who="B" talk /></div>

function Shell({ title, tone, value, total, children }: { title: string; tone: Tone; value: number; total: number; children: React.ReactNode }) {
  useClock()
  const doc = useDoc()
  const goal = doc.settings.goal * 60, spent = totalOf(doc, today()).s
  const reached = useRef(spent >= goal), [toast, setToast] = useState(false)
  useEffect(() => { if (!reached.current && spent >= goal) { reached.current = true; setToast(true) } }, [spent, goal])
  useEffect(() => { scrollTo(0, 0) }, [value])
  return <Ground tone={tone} onPointerDown={unlock}>
    <header className="bar"><button type="button" className="round plain" aria-label="나가기 (자동 저장)" onClick={() => go('/')}><Icon name="back" /></button>
      <span className="track" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={total} aria-valuenow={value}><i style={{ width: 100 * value / total + '%' }} /></span>
      <span className="time">{minutes(spent)}</span></header>
    {toast && <div className="toast" role="status"><p>오늘 목표 {doc.settings.goal}분을 채웠어요. 여기서 멈춰도 다음에 이 자리부터 이어집니다.</p>
      <button type="button" onClick={() => go('/')}>오늘은 여기까지</button><button type="button" className="ghost" onClick={() => setToast(false)}>계속하기</button></div>}
    <main className="stage" key={value}>{children}</main>
  </Ground>
}

export function LessonSession({ id }: { id: string }) {
  const lesson = lessonById.get(id)
  return lesson ? <Run key={id} lesson={lesson} /> : <Missing />
}
const Missing = () => <Ground tone="mint"><main className="stage"><h2>수업을 찾을 수 없습니다</h2><Next onClick={() => go('/')}>오늘 화면으로</Next></main></Ground>

function Run({ lesson }: { lesson: Lesson }) {
  const steps = stepsOf(lesson, lessons)
  const [i, setI] = useState(() => { const s = getDoc().lessons[lesson.id]; return Math.min(s?.step ?? 0, steps.length - 1) })
  const [over, setOver] = useState(false)
  const base = useRef(totalOf(getDoc(), today()))
  if (over) return <Finish lesson={lesson} before={base.current.s} />
  const step = steps[i]
  function next() {
    const last = i === steps.length - 1
    update(d => ({
      ...d, lessons: {
        ...d.lessons, [lesson.id]: { ...d.lessons[lesson.id], step: last ? 0 : i + 1, at: Date.now(), ...(last ? { done: d.lessons[lesson.id]?.done ?? today() } : {}) }
      }
    }))
    if (last) { tally(t => { t.done++ }); navigator.storage?.persist?.().catch(() => {}); setOver(true) } else setI(i + 1)
  }
  const recalled = (id: string) => (r: Result) => { update(d => ({ ...d, cards: { ...d.cards, [id]: learn(d.cards[id], r) } })); next() }
  return <Shell title={lesson.title} tone={tones[step.kind]} value={i} total={steps.length}>
    <p className="crumb">{weekName(lesson.week)} {lesson.day}일 · {lesson.title}</p>
    {step.kind === 'listen' && <Listen lesson={lesson} onDone={next} />}
    {step.kind === 'learn' && <Learn phrase={step.phrase} onDone={next} />}
    {step.kind === 'recall' && <Recall phrase={step.phrase} swap title="단어를 바꿔 말해 보세요" onDone={recalled(step.phrase.id)} />}
    {step.kind === 'role' && <Role lesson={lesson} onDone={next} />}
    {step.kind === 'read' && <Read lesson={lesson} onDone={next} />}
    {step.kind === 'mission' && <Mission lesson={lesson} onDone={next} />}
  </Shell>
}

function Finish({ lesson, before }: { lesson: Lesson; before: number }) {
  const doc = useDoc()
  const t = totalOf(doc, today()), next = nextLesson(doc, trackLessons(trackOf(lesson.week)))
  const mine = Object.entries(doc.cards).filter(([id]) => phraseById.has(id)).map(([, c]) => c)
  const tomorrow = mine.filter(c => c.due > today()).sort((a, b) => a.due.localeCompare(b.due))[0]?.due
  const count = mine.filter(c => c.due === tomorrow).length
  return <Ground tone="sun"><main className="stage finish"><Cheer />
    <h2>{lesson.title} 완료</h2>
    <p className="scene">이번에 {minutes(Math.max(0, t.s - before))}, 오늘 모두 {minutes(t.s)} 학습했어요.</p>
    {lesson.phrases.length > 0 && <ul className="learned">{lesson.phrases.map(p => <li key={p.id}><Sound voice="m" text={p.en} label={p.en + ' 듣기'} /><span><b lang={course.html}><Say text={p.en} /></b><small>{p.ko}</small></span></li>)}</ul>}
    {tomorrow && <p className="note">다음 복습은 {Number(tomorrow.slice(5, 7))}월 {Number(tomorrow.slice(8))}일, {count}개예요. 잊을 즈음 다시 물어볼게요.</p>}
    <div className="dock two">{next && <button type="button" onClick={() => go('/learn/' + next.id)}>다음 수업 하기</button>}<button type="button" className="primary" onClick={() => go('/')}>오늘은 여기까지</button></div>
  </main></Ground>
}

/** 복습. 틀린 표현은 끝에 한 번 더 나오고, 재시도 결과는 일정에 반영하지 않는다. */
export function ReviewSession({ then }: { then?: string }) {
  const [queue, setQueue] = useState(() => dueCards(getDoc()).filter(id => phraseById.has(id)).slice(0, reviewCap(getDoc().settings.goal)).map(id => ({ id, streak: getDoc().cards[id].streak, again: false })))
  const [i, setI] = useState(0), [ok, setOk] = useState(0)
  const first = queue.filter(q => !q.again).length
  const item = queue[i]
  if (!item) {
    const left = dueCards(getDoc()).filter(id => phraseById.has(id)).length
    return <Ground tone="sun"><main className="stage finish"><Cheer /><h2>{first ? '복습 끝' : '오늘 복습할 표현이 없어요'}</h2>
      {first > 0 && <p className="scene">{first}개 중 {ok}개를 스스로 떠올렸어요. 놓친 표현은 내일 다시 나와요.</p>}
      {left > 0 && <p className="note">남은 {left}개는 급하지 않아요. 내일 이어서 해도 됩니다.</p>}
      <div className="dock two">{then && lessonById.has(then) ? <><button type="button" onClick={() => go('/')}>오늘은 여기까지</button><button type="button" className="primary" onClick={() => go('/learn/' + then)}>수업으로 계속</button></> : <button type="button" className="primary" onClick={() => go('/')}>오늘 화면으로</button>}</div></main></Ground>
  }
  const phrase = phraseById.get(item.id)!
  return <Shell title="복습" tone="pink" value={i} total={queue.length}>
    <Recall phrase={phrase} swap={item.streak % 2 === 1} title={item.again ? '한 번 더 해 볼까요?' : course.name + '로 말해 보세요'} onDone={r => {
      if (!item.again) {
        update(d => d.cards[item.id] ? { ...d, cards: { ...d.cards, [item.id]: review(d.cards[item.id], r) } } : d)
        tally(t => { t.rev++ })
        if (r === 'ok') setOk(ok + 1); else setQueue([...queue, { ...item, again: true }])
      }
      setI(i + 1)
    }} />
  </Shell>
}

// ── 시작 위치 찾기 ────────────────────────────────────────
type Probe = { week: number; lesson: Lesson; kind: 'listen' | 'say'; phrase?: number }
const probes: Probe[] = [1, 3, 5, 8, 12, 17, 22, 28, 34, 40].filter(w => w <= weeks.length).flatMap(week => {
  const l = lessonById.get(`${prefix[lang]}${week}d6`)!, m = lessonById.get(`${prefix[lang]}${week}d3`)!
  return [{ week, lesson: l, kind: 'listen' as const }, { week, lesson: m, kind: 'say' as const, phrase: 1 }]
})
export function Placement() {
  const [i, setI] = useState(-1), [hits, setHits] = useState<boolean[]>([]), [level, setLevel] = useState(0)
  const p = probes[i]
  useEffect(() => { scrollTo(0, 0) }, [i])
  if (level) {
    const start = weeks[level - 1], L = hits.filter((h, k) => h && probes[k].kind === 'listen').length, S = hits.filter((h, k) => h && probes[k].kind === 'say').length, n = Math.ceil(hits.length / 2)
    const [fit, name] = level < 12 ? ['low', '초급'] as const : level < 34 ? ['mid', '중급'] as const : ['high', '고급'] as const
    const begin = (id: string) => { setSettings({ [course.start]: id }); setTrack('year'); go('/') }
    return <Ground tone="sun"><main className="stage finish"><Cheer /><h2>{level}주차부터 시작해 보세요</h2>
      <p className="scene">듣기 {L}/{n}, 표현 고르기 {S}/{n}. 말하기와 쓰기는 수업을 하면서 확인합니다.</p>
      <div className="card"><b>{start.title}</b><p>{start.about}</p></div>
      <p className="note">가벼운 확인이라 정확한 등급은 아니에요. 어렵거나 쉬우면 ‘과정’에서 언제든 다른 수업을 고르세요.</p>
      <p className="links"><button type="button" className="ghost" onClick={() => { setTrack(fit); go('/') }}>짧은 {name} 과정으로 시작</button></p>
      <div className="dock two"><button type="button" onClick={() => begin(course.first)}>1주차부터 할래요</button><button type="button" className="primary" onClick={() => begin(`${prefix[lang]}${level}d1`)}>{level}주차로 시작</button></div></main></Ground>
  }
  if (!p) return <Ground tone="sky"><main className="stage"><Cheer /><h2>나에게 맞는 시작 위치 찾기</h2><p>짧은 대화를 듣고 상황에 맞는 말을 고릅니다. 점점 어려워지며, 막히면 거기서 끝나요. 길어도 7분쯤 걸립니다.</p>
    <Next onClick={() => { unlock(); setI(0) }}>시작하기</Next><p className="links"><button type="button" className="ghost" onClick={() => go('/')}>나중에 하기</button></p></main></Ground>
  function next(ok: boolean) {
    const all = [...hits, ok]
    setHits(all)
    const endOfWeek = p.kind === 'say'
    // 둘 다 틀리면 마지막으로 통과한 주의 다음 주를 권한다
    if (endOfWeek && all.slice(-2).some(h => !h)) { setLevel(i < 2 ? 1 : all.slice(-2).some(Boolean) ? p.week : probes[i - 2].week + 1); return }
    if (i === probes.length - 1) { setLevel(Math.min(weeks.length, p.week + 1)); return }
    setI(i + 1)
  }
  return <Ground tone="sky"><header className="bar"><button type="button" className="round plain" aria-label="그만두기" onClick={() => go('/')}><Icon name="back" /></button><span className="track"><i style={{ width: 100 * i / probes.length + '%' }} /></span></header>
    <main className="stage" key={i}><Question p={p} onNext={next} /></main></Ground>
}
function Question({ p, onNext }: { p: Probe; onNext: (ok: boolean) => void }) {
  const [ok, setOk] = useState<boolean | null>(null)
  const talk = useTalk(p.lesson)
  const ph = p.lesson.phrases, target = ph[p.phrase ?? 0]
  const quiz = useRef(p.kind === 'listen' ? p.lesson.quiz : { q: `“${target.ko}”를 ${course.name}로 하면?`, options: [target.en, ...ph.filter(x => x !== target).map(x => x.en)] }).current
  return <><h2>{p.kind === 'listen' ? '듣고 답하세요' : '알맞은 말을 고르세요'}</h2>
    <p className="scene">{p.lesson.scene}</p>
    {p.kind === 'listen' && <Player {...talk} lesson={p.lesson} />}
    <Choice quiz={quiz} lang={p.kind === 'say' ? course.html : undefined} onPick={setOk} onNext={() => onNext(!!ok)} />
    {ok === null && <p className="links"><button type="button" className="ghost" onClick={() => onNext(false)}>모르겠어요</button></p>}</>
}
