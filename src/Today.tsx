import { useEffect } from 'react'
import { prefetch, unlock } from './audio'
import { tracks, weekName, type Lesson } from './course'
import { addDays, dueCards, today, type Doc } from './doc'
import { course, lang } from './lang'
import { lessons, phraseById, weekOf, weeks } from './lessons'
import { doneToday, suggest } from './practice'
import { go } from './route'
import { nextLesson, reviewSet, stepsOf } from './steps'
import { setSettings, setTrack, totalOf, trackLessons, trackNow, useDoc } from './store'
import { Face, Icon, minutes, Note } from './ui'

export const guide = lang === 'ja' ? '글자와 발음 길잡이' : '발음 길잡이'

/** 두 친구가 그 수업의 한마디를 나누는 그림 */
function Art({ lesson }: { lesson?: Lesson }) {
  const line = lesson?.lines.flatMap(l => l.en.split(/(?<=[.!?]) |(?<=[。？！])(?!」)/).filter(en => en.length > (lang === 'en' ? 4 : 2)).map(en => ({ who: l.who, en })))
    .reduce((a, b) => b.en.length < a.en.length ? b : a) ?? { who: 'A' as const, en: course.hello }
  return <div className="art" aria-hidden="true"><span className={'say ' + line.who.toLowerCase()} lang={course.html}>{line.en}</span><Face who="A" talk={line.who === 'A'} /><Face who="B" talk={line.who === 'B'} /></div>
}

export function Today() {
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
  const count = Math.min(due, reviewSet)
  const tip = suggest(doc), extra = doneToday(doc)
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
      {tip && <section className="tip-card"><h2>{extra ? `오늘 연습 ${extra}개를 마쳤어요` : '한 걸음 더'}</h2><p><b><Note text={tip.title} /></b><small> 약 {tip.time}</small><br /><Note text={tip.about} /></p>
        <div className="row"><button type="button" onClick={() => { unlock(); go(tip.path) }}>{extra ? '하나 더 하기' : '해 보기'}</button><a className="button ghost" href="#/drills">다른 연습</a></div></section>}
      <Days doc={doc} />
    </aside>
  </div>
}
export function Days({ doc }: { doc: Doc }) {
  const list = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6))
  const n = list.filter(d => totalOf(doc, d).s >= 60).length
  return <section><h2>최근 7일</h2><ol className="days">{list.map(d => {
    const s = totalOf(doc, d).s, name = '일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()]
    return <li key={d} data-on={s >= 60 || undefined}><i>{s >= 60 && <Icon name="check" />}</i><span>{d === today() ? '오늘' : name}</span><span className="sr">{minutes(s)}</span></li>
  })}</ol><p className="hint">{n ? `${n}일 학습했어요. 쉰 날의 분량이 밀려 쌓이지는 않아요.` : '짧게라도 한 번 해 볼까요?'}</p></section>
}
