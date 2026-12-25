import { useMemo, useState } from 'react'
import { unlock } from './audio'
import { addDays, dueCards, emptyTally, today, type Skill } from './doc'
import { course } from './lang'
import { lessonById, phraseById } from './lessons'
import { progressOf } from './practice'
import { go } from './route'
import { reviewSet } from './steps'
import { totalOf, useDoc } from './store'
import { Days } from './Today'
import { Say, Sound } from './ui'

export function Review() {
  const doc = useDoc(), date = today()
  const known = Object.entries(doc.cards).filter(([id]) => phraseById.has(id)).sort(([, a], [, b]) => a.due.localeCompare(b.due))
  const [find, setFind] = useState(''), [hard, setHard] = useState(false), [size, setSize] = useState(30)
  const list = useMemo(() => { const q = find.trim().toLowerCase(); return known.filter(([id, c]) => { const p = phraseById.get(id)!; return (!hard || c.miss || c.streak < 1) && (!q || p.en.toLowerCase().includes(q) || p.ko.includes(q)) }) }, [doc.cards, find, hard])
  const due = known.filter(([, c]) => c.due <= date).length
  const when = (d: string) => d <= date ? '오늘' : d === addDays(date, 1) ? '내일' : `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`
  return <><h1>복습</h1>
    {known.length ? <><p>{due ? `오늘 떠올려 볼 표현이 ${due}개 있어요.` : '오늘 복습은 모두 끝났어요.'}</p>
      {due > 0 && <div className="choices"><button type="button" className="primary" onClick={() => { unlock(); go('/practice') }}>복습 {Math.min(due, reviewSet)}개 시작</button></div>}
      <h2>배운 표현 {known.length}개</h2>
      <label className="find"><span className="sr">배운 표현 찾기</span><input className="field" type="search" placeholder="뜻이나 표현으로 찾기" value={find} onChange={e => { setFind(e.target.value); setSize(30) }} /></label>
      <div className="segment" role="group" aria-label="보일 표현">{([[false, '모두'], [true, '어려운 표현']] as const).map(([v, name]) => <button key={name} type="button" aria-pressed={hard === v} onClick={() => { setHard(v); setSize(30) }}>{name}</button>)}</div>
      {!list.length && <p className="hint">{find ? '찾는 표현이 없어요.' : '지금은 어려운 표현이 없어요.'}</p>}
      <ul className="learned">{list.slice(0, size).map(([id, c]) => { const p = phraseById.get(id)!; return <li key={id}><Sound voice="m" text={p.en} label={p.en + ' 듣기'} /><span><b lang={course.html}><Say text={p.en} /></b><small>{p.ko}</small></span><em data-due={c.due <= date || undefined}>{when(c.due)}</em></li> })}</ul>
      {list.length > size && <button type="button" onClick={() => setSize(size + 50)}>더 보기 ({list.length - size}개)</button>}</>
      : <><p>수업에서 배운 표현이 여기에 모여요. 다음 날부터 3일, 8일, 20일처럼 간격을 넓혀 가며 다시 물어봅니다.</p><div className="choices"><button type="button" className="primary" onClick={() => go('/')}>오늘 수업 보러 가기</button></div></>}</>
}

const areas: [Skill, string, string][] = [['L', '듣기', '대본 없이 듣고 첫 선택으로 채점'], ['R', '읽기', '첫 선택으로 채점'], ['S', '말하기', '음성 인식 또는 스스로 평가'], ['W', '쓰기', '자동 비교와 스스로 점검']]
export function Growth() {
  const doc = useDoc()
  const sum = emptyTally()
  for (let i = 0; i < 28; i++) { const t = totalOf(doc, addDays(today(), -i)); sum.s += t.s; for (const [k] of areas) { sum[k][0] += t[k][0]; sum[k][1] += t[k][1] } }
  const enough = areas.filter(([k]) => sum[k][1] >= 3), weak = enough.sort((a, b) => sum[a[0]][0] / sum[a[0]][1] - sum[b[0]][0] / sum[b[0]][1])[0]
  const tip: Record<Skill, string> = { L: '연습의 ‘받아쓰기’와 ‘소리 구별’로 놓친 소리를 찾아보세요.', R: '4일째와 7일째 수업의 읽기 글을 소리 내어 다시 읽어 보세요.', S: '연습의 ‘따라 말하기’로 문장을 입에 붙인 뒤 역할극을 다시 해 보세요.', W: '복습할 때 답하는 방법을 ‘쓰기’로 바꿔 보세요.' }
  const cards = Object.entries(doc.cards).filter(([id]) => phraseById.has(id)).map(([, c]) => c)
  const done = Object.entries(doc.lessons).filter(([id, l]) => l.done && lessonById.has(id)).length
  return <><h1>성장</h1>
    <dl className="totals"><div><dt>마친 수업</dt><dd>{done}</dd></div><div><dt>배운 표현</dt><dd>{cards.length}</dd></div><div><dt>오래 기억한 표현</dt><dd>{cards.filter(c => c.streak >= 3).length}</dd></div></dl>
    <h2>최근 4주, 영역별 성공률</h2>
    <ul className="areas">{areas.map(([k, name, how]) => { const [ok, n] = sum[k]; return <li key={k}><div><b>{name}</b><small>{how}</small></div>{n ? <><span className="track" aria-hidden="true"><i style={{ width: 100 * ok / n + '%' }} /></span><em>{n}번 중 {ok}번</em></> : <em>아직 측정 전</em>}</li> })}</ul>
    {weak && sum[weak[0]][0] < sum[weak[0]][1] && <p className="note"><b>다음에 해 볼 것</b> {tip[weak[0]]}</p>}
    <h2>더 해 본 연습</h2>
    <ul className="areas">{progressOf(doc).map(p => <li key={p.name}><b>{p.name}</b><span className="track" aria-hidden="true"><i style={{ width: 100 * p.done / p.all + '%' }} /></span><em>{p.all}개 중 {p.done}개</em></li>)}</ul>
    <p className="hint">연습 기록을 모은 값이며 공인 등급이 아닙니다.</p><Days doc={doc} /></>
}
