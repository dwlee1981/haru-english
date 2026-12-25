import { useRef, useState } from 'react'
import { trackOf, weekName, type Lesson } from './course'
import { dueCards, learn, review, today, type Result } from './doc'
import { course } from './lang'
import { lessonById, lessons, phraseById } from './lessons'
import { go } from './route'
import { Cheer, Ground, Missing, Shell, tones } from './Shell'
import { nextLesson, reviewDaily, reviewSet, stepsOf } from './steps'
import { Learn, Listen, Mission, Read, Recall, Role } from './steps-ui'
import { getDoc, tally, totalOf, trackLessons, update, useDoc } from './store'
import { minutes, Say, Sound } from './ui'

export function LessonSession({ id }: { id: string }) {
  const lesson = lessonById.get(id)
  return lesson ? <Run key={id} lesson={lesson} /> : <Missing />
}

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
    <p className="links"><button type="button" className="ghost" onClick={() => go('/shadow/' + lesson.id)}>이 대화 따라 말하기 (약 3분)</button></p>
    <div className="dock two">{next && <button type="button" onClick={() => go('/learn/' + next.id)}>다음 수업 하기</button>}<button type="button" className="primary" onClick={() => go('/')}>오늘은 여기까지</button></div>
  </main></Ground>
}

/** 복습. 틀린 표현은 끝에 한 번 더 나오고, 재시도 결과는 일정에 반영하지 않는다. */
export function ReviewSession({ then }: { then?: string }) {
  const [round, setRound] = useState(0)
  return <ReviewRun key={round} then={then} more={() => { scrollTo(0, 0); setRound(round + 1) }} />
}
function ReviewRun({ then, more }: { then?: string; more: () => void }) {
  const [queue, setQueue] = useState(() => dueCards(getDoc()).filter(id => phraseById.has(id)).slice(0, reviewSet).map(id => ({ id, streak: getDoc().cards[id].streak, again: false })))
  const [i, setI] = useState(0), [ok, setOk] = useState(0)
  const first = queue.filter(q => !q.again).length
  const item = queue[i]
  if (!item) {
    const left = dueCards(getDoc()).filter(id => phraseById.has(id)).length, lesson = then && lessonById.has(then)
    // 하루 권장량까지는 이어서 하기를 먼저 권하고, 채운 뒤에는 쉬어도 된다고 알린다
    const push = left > 0 && totalOf(getDoc(), today()).rev < reviewDaily(getDoc().settings.goal)
    const onward = () => go(lesson ? '/learn/' + then : '/')
    return <Ground tone="sun"><main className="stage finish"><Cheer /><h2>{first ? '복습 끝' : '오늘 복습할 표현이 없어요'}</h2>
      {first > 0 && <p className="scene">{first}개 중 {ok}개를 스스로 떠올렸어요. 놓친 표현은 내일 다시 나와요.</p>}
      {left > 0 && <p className="note">{push ? `잊기 전에 다시 볼 표현이 ${left}개 남았어요. ${Math.min(left, reviewSet)}개만 더 하면 오래 기억하는 데 도움이 돼요.` : `남은 ${left}개는 급하지 않아요. 내일 이어서 해도 됩니다.`}</p>}
      {left > 0 && !push && <p className="links"><button type="button" className="ghost" onClick={more}>그래도 {Math.min(left, reviewSet)}개 더 하기</button></p>}
      <div className="dock two">{push ? <><button type="button" onClick={onward}>{lesson ? '수업으로 계속' : '오늘은 여기까지'}</button><button type="button" className="primary" onClick={more}>{Math.min(left, reviewSet)}개 더 하기</button></>
        : <>{lesson && <button type="button" onClick={() => go('/')}>오늘은 여기까지</button>}<button type="button" className="primary" onClick={onward}>{lesson ? '수업으로 계속' : '오늘 화면으로'}</button></>}</div></main></Ground>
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
