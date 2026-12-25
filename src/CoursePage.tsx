import { useRef } from 'react'
import { unlock } from './audio'
import { tracks, weekName, type Track, type Week } from './course'
import { lang } from './lang'
import { inTrack, plan, weeks } from './lessons'
import { Pick } from './Settings'
import { nextLesson } from './steps'
import { setTrack, trackLessons, trackNow, useDoc } from './store'
import { guide } from './Today'
import { Icon } from './ui'

const about: Record<Track, string> = {
  year: '생활, 업무, 여행 같은 상황을 따라 일 년 동안 배웁니다.',
  low: '처음 배우는 분께 맞아요. 기본 문장을 두 단계로 익힙니다.',
  mid: '짧은 문장은 말할 수 있는 분께 맞아요. 경험, 조건, 이유를 이어 말합니다.',
  high: '일상 대화가 편한 분께 맞아요. 뉘앙스와 논리를 다듬습니다.'
}
export function Course() {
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
