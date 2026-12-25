// 수업 밖 연습의 진행 화면
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { canRecord, fetchClip, playOwn, record, stop, unlock } from './audio'
import { voiceOf, type Lesson, type Phrase, type Voice } from './course'
import { learn, type Result } from './doc'
import { noteClips, pairClips, topicClips, type NoteItem, type PairSet, type Side, type Topic } from './extra'
import { check, words, type Verdict } from './grade'
import { course, lang } from './lang'
import { lessonById, notes, pairSets, phraseById, topics } from './lessons'
import { dictationId, heardLines, mark, shadowId, shuffle, weakCards } from './practice'
import { go } from './route'
import { Cheer, Ground, Missing, Shell } from './Shell'
import { Compare, Recall, score, Tiles } from './steps-ui'
import { getDoc, update } from './store'
import { Choice, Face, Icon, Next, Note, Say, Sound } from './ui'

const load = (clips: [Voice, string][]) => useEffect(() => { clips.forEach(([v, t]) => void fetchClip(v, t).catch(() => {})) }, [])
/** 배운 것을 복습 카드로 넣는다. 이미 있는 카드는 틀렸을 때만 일정이 당겨진다. */
const keep = (results: Record<string, Result>) => update(d => ({ ...d, cards: { ...d.cards, ...Object.fromEntries(Object.entries(results).map(([id, r]) => [id, learn(d.cards[id], r)])) } }))

function Done({ title, text, again, children }: { title: string; text: ReactNode; again?: () => void; children?: ReactNode }) {
  return <Ground tone="sun"><main className="stage finish"><Cheer /><h2>{title}</h2><p className="scene">{text}</p>{children}
    <div className="dock two">{again ? <button type="button" onClick={again}>한 번 더</button> : <button type="button" onClick={() => go('/drills')}>다른 연습</button>}<button type="button" className="primary" onClick={() => go('/')}>오늘 화면으로</button></div></main></Ground>
}
/** 같은 연습을 처음부터 다시 할 수 있게 감싼다 */
function Again({ children }: { children: (again: () => void) => ReactNode }) {
  const [n, setN] = useState(0)
  return <div key={n}>{children(() => { scrollTo(0, 0); setN(n + 1) })}</div>
}

// ── 문형 노트 ─────────────────────────────────────────────
export function NoteSession({ id }: { id: string }) {
  const note = notes.find(n => n.id === id)
  return note ? <Again key={id}>{again => <NoteRun note={note} again={again} />}</Again> : <Missing>문형을 찾을 수 없습니다</Missing>
}
function NoteRun({ note, again }: { note: NoteItem; again: () => void }) {
  const [i, setI] = useState(0), miss = useRef(false)
  load(noteClips(note))
  const next = () => setI(i + 1)
  const answered = (r: Result) => {
    if (r !== 'ok') miss.current = true
    if (i === 4) { keep({ [note.id]: miss.current ? 'miss' : 'ok' }); mark(note.id) }
    next()
  }
  if (i === 5) return <Done title={note.title + ' 완료'} text="예문은 내일부터 복습에서 다시 물어볼게요." again={again}><Examples list={note.examples} /></Done>
  return <Shell title={note.title} tone={i === 0 ? 'sun' : i < 3 ? 'mint' : 'pink'} value={i} total={5}>
    <p className="crumb">문형 노트 · {note.level}</p>
    {i === 0 && <><h2>{note.title}</h2><div className="card"><p className="pattern"><Note text={note.pattern} /></p><p><Note text={note.about} /></p></div>
      <Examples list={note.examples.slice(0, 3)} />
      <div className="tip"><Face who="B" talk /><p><Note text={note.trap} /></p></div><Next onClick={next}>써 보기</Next></>}
    {i === 1 && <><h2>알맞은 말 고르기</h2><Choice quiz={note.quiz} lang={/[가-힣]/.test(note.quiz.options.join('')) ? undefined : course.html} onPick={ok => { if (!ok) miss.current = true }} onNext={next} /></>}
    {i === 2 && <Tiles phrase={note.examples[3]} onDone={next} />}
    {i > 2 && <Recall key={i} phrase={note.card} swap={i === 4} title={course.name + '로 말해 보세요'} onDone={answered} />}
  </Shell>
}
const Examples = ({ list }: { list: Phrase[] }) => <ul className="learned examples">{list.map(e => <li key={e.id}><Sound voice={e.id.endsWith('e2') ? 'f' : 'm'} text={e.en} label={e.en + ' 듣기'} /><span><b lang={course.html}><Say text={e.en} /></b><small>{e.ko}</small></span></li>)}</ul>

// ── 주제별 단어: 다섯 개씩 보고, 소리만 듣고 뜻을 고른다 ─────
export function WordSession({ id }: { id: string }) {
  const topic = topics.find(t => t.id === id)
  return topic ? <Again key={id}>{again => <WordRun topic={topic} again={again} />}</Again> : <Missing>주제를 찾을 수 없습니다</Missing>
}
function WordRun({ topic, again }: { topic: Topic; again: () => void }) {
  const steps = useMemo(() => [0, 5].flatMap(from => {
    const part = topic.words.slice(from, from + 5)
    return [{ list: part }, ...shuffle(part).map(word => ({ word, quiz: { q: '들리는 말의 뜻은 무엇인가요?', options: [word.ko, ...shuffle(topic.words.filter(x => x !== word)).slice(0, 2).map(x => x.ko)] } }))]
  }), [topic])
  const [i, setI] = useState(0), missed = useRef(new Set<string>())
  load(topicClips(topic))
  function next() {
    if (i === steps.length - 1) { keep(Object.fromEntries(topic.words.map(w => [w.id, missed.current.has(w.id) ? 'miss' : 'ok']))); mark(topic.id) }
    setI(i + 1)
  }
  const step = steps[i]
  if (!step) return <Done title={topic.title + ' 완료'} text={`단어 ${topic.words.length}개 중 ${topic.words.length - missed.current.size}개를 듣고 바로 알았어요. 내일부터 복습에서 다시 만나요.`} again={again} />
  return <Shell title={topic.title} tone={'list' in step ? 'sun' : 'sky'} value={i} total={steps.length}>
    <p className="crumb">주제별 단어 · {topic.title}</p>
    {'list' in step ? <><h2>눌러서 듣고 따라 해 보세요</h2>{step.list!.map(w => <div className="card word" key={w.id}><Sound voice="m" text={w.en} label={w.en + ' 듣기'} /><div><b lang={course.html}><Say text={w.en} /></b> <span className="meaning">{w.ko}</span></div>
      <Sound voice="f" text={w.swapEn} label={'예문 듣기: ' + w.swapEn} /><div><span lang={course.html}><Say text={w.swapEn} /></span><small>{w.swapKo}</small></div></div>)}<Next focus={false} onClick={next}>소리로 확인하기</Next></>
      : <WordQuiz key={i} word={step.word!} quiz={step.quiz!} onNext={next} onMiss={() => missed.current.add(step.word!.id)} />}
  </Shell>
}
function WordQuiz({ word, quiz, onNext, onMiss }: { word: Phrase; quiz: { q: string; options: string[] }; onNext: () => void; onMiss: () => void }) {
  const [shown, setShown] = useState(false)
  return <><h2>듣고 뜻 고르기</h2><div className="listen-card"><Sound big auto voice="m" text={word.en} />{shown && <p className="phrase small" lang={course.html}><Say text={word.en} /></p>}</div>
    <Choice quiz={quiz} onPick={ok => { score('L', ok); if (!ok) onMiss(); setShown(true) }} onNext={onNext} /></>
}

// ── 소리 구별 ─────────────────────────────────────────────
export function PairSession({ id }: { id: string }) {
  const set = pairSets.find(s => s.id === id)
  return set ? <Again key={id}>{again => <PairRun set={set} again={again} />}</Again> : <Missing>연습을 찾을 수 없습니다</Missing>
}
const SideText = ({ side }: { side: Side }) => <><b lang={course.html}>{side.text}</b>{side.reading && <i className="py">{side.reading}</i>}<small>{side.ko}</small></>
function PairRun({ set, again }: { set: PairSet; again: () => void }) {
  // 짝마다 두 번, 목소리를 바꿔 묻는다
  const trials = useMemo(() => shuffle(set.pairs.flatMap(pair => { const first: Voice = Math.random() < .5 ? 'f' : 'm'; return [first, first === 'f' ? 'm' as const : 'f' as const].map(voice => ({ pair, voice, answer: Math.random() < .5 ? 0 : 1 })) })), [set])
  const [i, setI] = useState(-1), [picked, setPicked] = useState<number | null>(null), [hits, setHits] = useState(0)
  load(pairClips(set))
  const t = trials[i]
  function next() {
    if (i === trials.length - 1) mark(set.id, hits >= 8)
    setPicked(null); setI(i + 1)
  }
  if (i === trials.length) return <Done title={`${trials.length}개 중 ${hits}개`} text={hits >= 8 ? '두 소리를 잘 구별하고 있어요.' : '귀는 여러 번에 걸쳐 열려요. 오늘 한 번 더 하거나 내일 다시 해 보세요.'} again={again} />
  return <Shell title={set.title} tone="sky" value={i + 1} total={trials.length + 1}>
    <p className="crumb">소리 구별</p>
    {!t ? <><h2><Note text={set.title} /></h2><p><Note text={set.about} /></p><ul className="pairs">{set.pairs.map(([a, b]) => <li key={a.text}>{[a, b].map(x => <div key={x.text}><Sound voice="f" text={x.text} label={x.text + ' 듣기'} /><span><SideText side={x} /></span></div>)}</li>)}</ul><Next focus={false} onClick={() => { unlock(); setI(0) }}>듣고 구별하기</Next></>
      : <div key={i}><h2>어느 쪽이 들렸나요?</h2><div className="listen-card"><Sound big auto voice={t.voice} text={t.pair[t.answer].text} label="다시 듣기" /></div>
        <div className="sides">{t.pair.map((x, k) => <button key={k} type="button" aria-disabled={picked !== null} className={'option ' + (picked === null ? '' : k === t.answer ? 'right' : k === picked ? 'wrong' : 'dim')} onClick={() => {
          if (picked !== null) return
          const ok = k === t.answer
          setPicked(k); score('L', ok); if (ok) setHits(hits + 1)
        }}><SideText side={x} /></button>)}</div>
        {picked !== null && <><p role="status" className={picked === t.answer ? 'good' : 'bad'}>{picked === t.answer ? '맞았어요.' : `들린 것은 ‘${t.pair[t.answer].ko}’ 쪽이에요. 번갈아 들어 보세요.`}</p>
          <div className="row">{t.pair.map(x => <span key={x.text} className="compare"><Sound voice={t.voice} text={x.text} label={x.text + ' 비교해 듣기'} /><span lang={course.html}>{x.text}</span></span>)}</div><Next onClick={next}>계속</Next></>}</div>}
  </Shell>
}

// ── 받아쓰기 ──────────────────────────────────────────────
export const DictationSession = () => <Again>{again => <DictationRun again={again} />}</Again>
function DictationRun({ again }: { again: () => void }) {
  const lines = useMemo(() => shuffle([...new Map(heardLines(getDoc()).map(l => [l.text, l])).values()]).slice(0, 6), [])
  const [i, setI] = useState(0), [ok, setOk] = useState(0)
  load(lines.map(l => [l.voice, l.text]))
  if (lines.length < 3) return <Missing>표현을 3개 배운 뒤 다시 와 주세요</Missing>
  if (i === lines.length) return <Done title="받아쓰기 끝" text={`${lines.length}개 중 ${ok}개를 정확히 적었어요.`} again={again} />
  return <Shell title="받아쓰기" tone="sky" value={i} total={lines.length}><p className="crumb">받아쓰기</p>
    <Dictate key={i} line={lines[i]} onDone={right => { score('L', right); if (right) setOk(ok + 1); if (i === lines.length - 1) mark(dictationId); setI(i + 1) }} /></Shell>
}
function Dictate({ line, onDone }: { line: { voice: Voice; text: string; ko: string }; onDone: (ok: boolean) => void }) {
  const [text, setText] = useState(''), [verdict, setVerdict] = useState<Verdict | null>(null), [ko, setKo] = useState(false)
  if (verdict) return <><h2>들은 문장</h2><Compare text={text} target={line.text} verdict={verdict} voice={line.voice} label={verdict === 'right' ? '정확해요!' : '표시한 부분을 다시 들어 보세요'} /><p className="note">{line.ko}</p><Next onClick={() => onDone(verdict === 'right')}>계속</Next></>
  return <><h2>들리는 대로 적어 보세요</h2><div className="listen-card"><Sound big auto voice={line.voice} text={line.text} label="다시 듣기" /></div>
    {ko && <p className="cue">{line.ko}</p>}
    <form onSubmit={e => { e.preventDefault(); if (words(text).length) { stop(); setVerdict(check(text, [line.text])) } }}>
      <input className="field" lang={course.html} aria-label="들은 문장" placeholder={{ en: '들은 문장을 써 보세요', zh: '한자나 병음으로 써 보세요', ja: '가나나 로마자로 써 보세요' }[lang]} value={text} onChange={e => setText(e.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" />
      <div className="dock"><button className="primary" disabled={!words(text).length}>확인</button></div></form>
    <p className="links">{!ko && <button type="button" className="ghost" onClick={() => setKo(true)}>뜻 보기</button>}<button type="button" className="ghost" onClick={() => setVerdict('wrong')}>모르겠어요</button></p></>
}

// ── 따라 말하기: 녹음은 화면을 떠나면 사라진다 ────────────────
export function ShadowSession({ id }: { id: string }) {
  const lesson = lessonById.get(id)
  return lesson ? <Again key={id}>{again => <ShadowRun lesson={lesson} again={again} />}</Again> : <Missing />
}
function ShadowRun({ lesson, again }: { lesson: Lesson; again: () => void }) {
  const [i, setI] = useState(0)
  load(lesson.lines.map(l => [voiceOf(l.who), l.en]))
  if (i === lesson.lines.length) return <Done title="따라 말하기 끝" text={`‘${lesson.title}’ 대화를 끝까지 말해 봤어요.`} again={again} />
  const line = lesson.lines[i]
  return <Shell title="따라 말하기" tone="sky" value={i} total={lesson.lines.length}><p className="crumb">따라 말하기 · {lesson.title}</p>
    <h2>듣고 그대로 따라 말해 보세요</h2>
    <div className="card speech"><p className="phrase" lang={course.html}><Say text={line.en} /></p><p className="meaning">{line.ko}</p><Sound big auto voice={voiceOf(line.who)} text={line.en} label="원어 듣기" /></div>
    <Mine key={i} />
    <Next focus={false} onClick={() => { if (i === lesson.lines.length - 1) mark(shadowId); setI(i + 1) }}>다음 문장</Next></Shell>
}
function Mine() {
  const [state, setState] = useState<'idle' | 'wait' | 'on' | 'error'>('idle'), [url, setUrl] = useState('')
  const take = useRef<Awaited<ReturnType<typeof record>> | null>(null), alive = useRef(true), last = useRef('')
  useEffect(() => { alive.current = true; return () => { alive.current = false; take.current?.cancel(); if (last.current) URL.revokeObjectURL(last.current) } }, [])
  if (!canRecord) return <p className="hint">이 브라우저에서는 녹음할 수 없어요. 소리 내어 두 번 따라 말해 보세요.</p>
  async function toggle() {
    if (state === 'wait') return
    if (state === 'on') {
      const made = await take.current!.finish(); take.current = null
      if (!alive.current) { URL.revokeObjectURL(made); return }
      if (last.current) URL.revokeObjectURL(last.current)
      last.current = made; setUrl(made); setState('idle'); void playOwn(made); return
    }
    setState('wait')
    try { const t = await record(); if (!alive.current) { t.cancel(); return } take.current = t; setState('on') } catch { if (alive.current) setState('error') }
  }
  return <div className="mine-voice"><button type="button" className={'round big mic' + (state === 'on' ? ' on' : '')} aria-label={state === 'on' ? '녹음 끝내기' : '내 목소리 녹음'} onClick={() => void toggle()}><Icon name={state === 'on' ? 'stop' : 'mic'} /></button>
    <div><p role="status">{state === 'on' ? '녹음 중이에요. 다 말하면 다시 누르세요.' : state === 'error' ? '마이크를 쓸 수 없어요. 녹음 없이 소리 내어 따라 해도 좋아요.' : url ? '원어와 번갈아 들으며 길이와 높낮이를 비교해 보세요.' : '눌러서 녹음하고 원어와 비교해 보세요.'}</p>
      {url && state !== 'on' && <button type="button" onClick={() => void playOwn(url)}>내 목소리 듣기</button>}<p className="hint">녹음은 이 화면에서만 쓰고 저장하거나 보내지 않아요.</p></div></div>
}

// ── 약한 표현 ─────────────────────────────────────────────
export const WeakSession = () => <Again>{again => <WeakRun again={again} />}</Again>
function WeakRun({ again }: { again: () => void }) {
  const list = useMemo(() => weakCards(getDoc()).slice(0, 8), []), [i, setI] = useState(0), [ok, setOk] = useState(0)
  if (!list.length) return <Missing>지금은 약한 표현이 없어요</Missing>
  if (i === list.length) return <Done title="약한 표현 연습 끝" text={`${list.length}개 중 ${ok}개를 떠올렸어요. 복습 날짜는 그대로예요.`} again={again} />
  return <Shell title="약한 표현" tone="pink" value={i} total={list.length}><p className="crumb">약한 표현 · {i + 1}/{list.length}</p>
    <Recall key={i} phrase={phraseById.get(list[i])!} swap={i % 2 === 1} title={course.name + '로 말해 보세요'} onDone={r => { if (r === 'ok') setOk(ok + 1); setI(i + 1) }} /></Shell>
}
