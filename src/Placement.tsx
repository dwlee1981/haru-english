import { useEffect, useRef, useState } from 'react'
import { unlock } from './audio'
import { prefix, type Lesson } from './course'
import { course, lang } from './lang'
import { lessonById, weeks } from './lessons'
import { go } from './route'
import { Cheer, Ground } from './Shell'
import { Player, useTalk } from './steps-ui'
import { setSettings, setTrack } from './store'
import { Choice, Icon, Next } from './ui'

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
