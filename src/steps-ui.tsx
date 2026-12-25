import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { canListen, listen, play, stop } from './audio'
import { tileOf, missionClip, voiceOf, type Lesson, type Line, type Phrase } from './course'
import type { Input, Result } from './doc'
import { bitsOf, sound } from './kana'
import { course, lang } from './lang'
import { pinyin } from './lessons'
import { check, missing, words, type Verdict } from './grade'
import { setSettings, tally, useDoc } from './store'
import { Choice, Face, Icon, Next, Note, Say, Sound } from './ui'

export const score = (skill: 'L' | 'R' | 'S' | 'W', ok: boolean) => tally(t => { t[skill][1]++; if (ok) t[skill][0]++ })

/** 표현 끝의 문장부호를 뺀다 */
const bare = (s: string) => s.replace(/[.!?。？！]$/, '')

/** 대화를 첫 줄부터 이어서 재생한다 */
export function useTalk(lesson: Lesson) {
  const { settings } = useDoc()
  const [at, setAt] = useState(-1), [heard, setHeard] = useState(false), [failed, setFailed] = useState(false)
  const run = useRef(0)
  useEffect(() => () => { run.current++; stop() }, [])
  async function all(slow = settings.slow) {
    if (at >= 0) { run.current++; stop(); setAt(-1); return }
    const id = ++run.current
    setFailed(false)
    for (let i = 0; i < lesson.lines.length; i++) {
      setAt(i)
      const r = await play(voiceOf(lesson.lines[i].who), lesson.lines[i].en, slow)
      if (id !== run.current) return
      if (r !== 'end') { setAt(-1); if (r === 'error') setFailed(true); return }
      await new Promise(ok => setTimeout(ok, 350))
      if (id !== run.current) return
    }
    setAt(-1); setHeard(true)
  }
  return { at, heard, failed, all }
}
export const Player = ({ lesson, at, all }: { lesson: Lesson; at: number; all: (slow?: boolean) => void }) => <div className="player">
  <div className="stand"><Face who="A" talk={lesson.lines[at]?.who === 'A'} on={lesson.lines[at]?.who === 'A'} />
  <button type="button" className="round big" onClick={() => all()} aria-label={at >= 0 ? '멈추기' : '대화 재생'}><Icon name={at >= 0 ? 'stop' : 'play'} /></button>
  <Face who="B" talk={lesson.lines[at]?.who === 'B'} on={lesson.lines[at]?.who === 'B'} /></div>
  <div className="pace"><button type="button" className="ghost" disabled={at >= 0} onClick={() => all(true)}>천천히</button>
  <span className="beads" aria-hidden="true">{lesson.lines.map((l, i) => <i key={i} className={(l.who === 'A' ? 'a' : 'b') + (i === at ? ' on' : '')} />)}</span></div>
</div>

// ── 듣기 ──────────────────────────────────────────────────
export function Listen({ lesson, onDone }: { lesson: Lesson; onDone: () => void }) {
  const { settings } = useDoc()
  const { at, heard, failed, all } = useTalk(lesson)
  const [script, setScript] = useState(false), [answered, setAnswered] = useState(false), [ko, setKo] = useState(true)
  const open = script || answered
  return <>
    <h2>{answered ? '대본으로 확인하기' : '대화 듣기'}</h2>
    <p className="scene">{lesson.scene}</p>
    <Player lesson={lesson} at={at} all={all} />
    {failed && <p role="alert">소리를 재생할 수 없습니다. 대본으로 진행해 주세요.</p>}
    {open && <><Script lesson={lesson} at={at} ko={ko} />
      <button type="button" className="ghost" aria-pressed={ko} onClick={() => setKo(!ko)}>{ko ? '해석 숨기기' : '해석 보기'}</button></>}
    {!open && !heard && <p className="hint">대본 없이 먼저 들어 보세요. 여러 번 들어도 괜찮아요.</p>}
    {(heard || script || failed || answered) &&
      <Choice quiz={lesson.quiz} onPick={ok => { setAnswered(true); if (!script) score('L', ok) }} onNext={onDone} />}
    {!open && <button type="button" className="ghost" onClick={() => { setScript(true) }}>소리 없이 대본으로 보기</button>}
  </>
}

function Script({ lesson, at, ko }: { lesson: Lesson; at: number; ko: boolean }) {
  return <ol className="talk">{lesson.lines.map((l, i) => <Bubble key={i} line={l} on={i === at} ko={ko} phrases={lesson.phrases} />)}</ol>
}
function Bubble({ line, on, ko, phrases }: { line: Line; on?: boolean; ko: boolean; phrases: Phrase[] }) {
  const key = phrases.map(p => bare(p.en)).find(e => line.en.toLowerCase().includes(e.toLowerCase()))
  const from = key ? line.en.toLowerCase().indexOf(key.toLowerCase()) : -1
  return <li className={line.who === 'A' ? 'them' : 'me'} data-on={on || undefined}>
    <Face who={line.who} talk={on} />
    <button type="button" onClick={() => play(voiceOf(line.who), line.en)} aria-label={'문장 듣기: ' + line.en}>
      <span lang={course.html}>{key ? <><Say text={line.en} to={from} /><mark><Say text={line.en} from={from} to={from + key.length} /></mark><Say text={line.en} from={from + key.length} /></> : <Say text={line.en} />}</span>
      {ko && <small><Note text={line.ko} /></small>}
    </button>
  </li>
}

// ── 표현 익히기: 듣고, 뜻을 보고, 단어를 순서대로 놓는다 ──
export function Learn({ phrase, onDone }: { phrase: Phrase; onDone: () => void }) {
  const [build, setBuild] = useState(false)
  if (!build) return <>
    <h2>새 표현</h2>
    <div className="card speech">
      <p className="phrase" lang={course.html}><Say text={phrase.en} /></p>
      <p className="meaning">{phrase.ko}</p>
      <Sound big auto voice="m" text={phrase.en} />
    </div>
    <div className="tip"><Face who="B" talk /><p><Note text={phrase.note} /></p></div>
    <p className="hint">소리 내어 두 번 따라 해 보세요.</p>
    <Next onClick={() => setBuild(true)}>문장 만들어 보기</Next>
  </>
  return <Tiles phrase={phrase} onDone={onDone} />
}
export function Tiles({ phrase, onDone }: { phrase: Phrase; onDone: () => void }) {
  const pieces = useMemo(() => {
    // 중국어와 일본어는 글자가 아니라 단어 단위로 놓는다. at은 문장 안의 위치로, 읽기를 찾는 데 쓴다.
    let end = 0
    const parts = phrase.words.map(w => { const at = phrase.en.indexOf(w, end), text = tileOf(w); end = at + w.length; return { text, at: at + w.indexOf(text) } }).filter(w => w.text)
    const all = parts.map(w => w.text)
    const order = all.map((text, i) => ({ text, i }))
    for (let n = 0; n < 8; n++) {
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[order[i], order[j]] = [order[j], order[i]] }
      if (order.some((o, k) => o.text !== all[k])) break
    }
    return { all, order, parts }
  }, [phrase])
  const [used, setUsed] = useState<number[]>([]), [wrong, setWrong] = useState(false)
  const Piece = ({ i }: { i: number }) => { const { text, at } = pieces.parts[i]; return lang !== 'en' ? <Say text={phrase.en} from={at} to={at + text.length} /> : <>{text}</> }
  const full = used.length === pieces.all.length
  const right = full && used.every((u, k) => pieces.all[u] === pieces.all[k])
  useEffect(() => { if (full) { setWrong(!right); if (right) void play('m', phrase.en) } }, [full, right])
  return <>
    <h2>단어를 순서대로 눌러 보세요</h2>
    <p className="cue"><Note text={phrase.ko} /></p>
    <div className={'slots ' + (right ? 'right' : wrong ? 'wrong' : '')} aria-label="만든 문장">
      {used.map((u, k) => <button key={u} type="button" className="tile" disabled={right} aria-label={pieces.all[u] + ' 빼기'} onClick={() => { setUsed(used.filter((_, x) => x !== k)); setWrong(false) }} lang={course.html}><Piece i={u} /></button>)}
    </div>
    <div className="tiles">{pieces.order.map(o => <button key={o.i} type="button" className="tile" lang={course.html} disabled={used.includes(o.i)} onClick={() => setUsed([...used, o.i])}><Piece i={o.i} /></button>)}</div>
    {wrong && <div role="status"><p className="bad">순서가 조금 달라요. 단어를 눌러 빼고 다시 놓아 보세요.</p><p className="answer" lang={course.html}><Say text={phrase.en} /></p></div>}
    {right && <><p role="status" className="good">좋아요! <span lang={course.html}><Say text={phrase.en} /></span></p><Next onClick={onDone}>계속</Next></>}
  </>
}

/** 일본어 힌트로 보일 첫 단어의 길이 */
const headJa = (text: string) => { const w = bitsOf(pinyin.get(text)?.[0] ?? text), len = (n: number) => w.slice(0, n).flat().reduce((n, b) => n + b.t.length, 0); return len(1) > 1 || w.length < 3 ? len(1) : len(2) }
/** 힌트로 보일 첫머리. 한 단어짜리 답은 첫 글자만 보여 답이 드러나지 않게 한다. */
function Head({ text }: { text: string }) {
  if (lang === 'en') { const w = text.split(' '); return <>{w.length > 2 ? w.slice(0, 2).join(' ') : w.length > 1 ? w[0] : text[0]}</> }
  const size = bare(text).length, n = lang === 'zh' ? 2 : headJa(text)
  if (n < size) return <Say text={text} to={n} />
  return <>{lang === 'zh' ? text[0] : sound(bitsOf(pinyin.get(text)?.[0] ?? text)[0])[0]}</>
}
// ── 떠올리기: 한국어 상황만 보고 배우는 말로 답한다 ─────────────
const modes: [Input, string][] = [['type', '쓰기'], ['speak', '말하기'], ['think', '혼자 말하기']]
export function Recall({ phrase, swap, title, onDone }: { phrase: Phrase; swap: boolean; title: string; onDone: (r: Result) => void }) {
  const cue = swap ? phrase.swapKo : phrase.ko, target = swap ? phrase.swapEn : phrase.en
  const [hint, setHint] = useState(false)
  return <>
    <h2>{title}</h2>
    <p className="cue"><Note text={cue} /></p>
    {hint && <p className="hint">첫머리: <b lang={course.html}><Head text={target} /> …</b></p>}
    <Answer targets={swap ? [target] : [target, ...phrase.alts]} voice={swap ? 'f' : 'm'} hint={hint} onHint={() => setHint(true)}
      note={swap ? <>바탕 표현: <span lang={course.html}><Say text={phrase.en} /></span></> : pinyin.has(phrase.note) ? <span lang={course.html}><Say text={phrase.note} /></span> : <Note text={phrase.note} />}
      onDone={(v, input) => {
        const ok = v === 'right'
        score(input === 'type' ? 'W' : 'S', ok && !hint)
        onDone(!ok ? 'miss' : hint ? 'hint' : 'ok')
      }} />
  </>
}

function Answer({ targets, voice, hint, onHint, note, onDone }: {
  targets: string[]; voice: 'f' | 'm'; hint: boolean; onHint: () => void; note: ReactNode; onDone: (v: Verdict, input: Input) => void
}) {
  const { settings } = useDoc()
  const [mode, setMode] = useState<Input>(settings.input === 'speak' && !canListen ? 'think' : settings.input)
  const [text, setText] = useState(''), [verdict, setVerdict] = useState<Verdict | 'self' | null>(null)
  const target = targets[0]
  function choose(m: Input) { setMode(m); setText(''); setSettings({ input: m }) }
  if (verdict) {
    const self = verdict === 'self' || verdict === 'close'
    return <>
      <Compare text={text} target={target} verdict={verdict} voice={voice} label={verdict === 'right' ? '맞았어요!' : verdict === 'wrong' ? '이렇게 말해요' : verdict === 'close' ? '거의 비슷해요. 표시한 부분을 비교해 보세요' : '예시와 비교해 보세요'} />
      <p className="note">{note}</p>
      {self ? <div className="dock two">
        <button type="button" onClick={() => onDone('wrong', mode)}>다시 볼래요</button>
        <button type="button" className="primary" onClick={() => onDone('right', mode)}>{verdict === 'close' ? '뜻은 같아요' : '말할 수 있었어요'}</button>
      </div> : <Next onClick={() => onDone(verdict as Verdict, mode)}>계속</Next>}
    </>
  }
  return <>
    <div className="segment" role="group" aria-label="답하는 방법">{modes.filter(([m]) => m !== 'speak' || canListen).map(([m, label]) =>
      <button key={m} type="button" aria-pressed={mode === m} onClick={() => choose(m)}>{label}</button>)}</div>
    {mode === 'type' && <form onSubmit={e => { e.preventDefault(); if (words(text).length) setVerdict(check(text, targets)) }}>
      <input className="field" lang={course.html} autoFocus aria-label={course.name + '로 쓰기'} placeholder={{ en: '영어로 써 보세요', zh: '한자나 병음으로 써 보세요', ja: '일본어나 로마자로 써 보세요' }[lang]} value={text} onChange={e => setText(e.target.value)} autoCapitalize="sentences" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" />
      <div className="dock"><button className="primary" disabled={!words(text).length}>확인</button></div>
    </form>}
    {mode === 'speak' && <Speak text={text} setText={setText} onDone={() => setVerdict(check(text, targets, true))} />}
    {mode === 'think' && <><p className="hint">소리 내어 말하거나 속으로 답한 뒤 예시와 비교하세요.</p><Next focus={false} onClick={() => setVerdict('self')}>예시와 비교하기</Next></>}
    <p className="links">{!hint && <button type="button" className="ghost" onClick={onHint}>힌트 보기</button>}
      <button type="button" className="ghost" onClick={() => setVerdict('wrong')}>모르겠어요</button></p>
  </>
}

/** 내 답과 정답을 나란히 보이고, 빠졌거나 다른 곳에 밑줄을 긋는다 */
export const Compare = ({ text, target, verdict, voice, label }: { text: string; target: string; verdict: Verdict | 'self'; voice: 'f' | 'm'; label: string }) => <>
  {text && <p className="mine"><small>내 답</small><span lang={course.html}>{text}</span></p>}
  <div className={'card result ' + verdict}>
    <p role="status">{label}</p>
    <p className="phrase" lang={course.html}>{lang !== 'en' ? <Marked target={target} answer={text && verdict !== 'right' ? text : ''} /> : (text && verdict !== 'right' ? missing(text, target) : [{ text: target, miss: false }]).map((w, i) => <span key={i}>{w.miss ? <u>{w.text}</u> : w.text} </span>)}</p>
    <Sound voice={voice} text={target} auto label="정답 듣기" />
  </div></>

/** 중국어·일본어 정답. 답안과 다른 글자에 밑줄을 긋는다. */
function Marked({ target, answer }: { target: string; answer: string }) {
  let at = 0
  return <>{(answer ? missing(answer, target) : [{ text: target, miss: false }]).map((w, i) => {
    const from = at; at += w.text.length
    const part = <Say text={target} from={from} to={at} />
    return w.miss ? <u key={i}>{part}</u> : <span key={i}>{part}</span>
  })}</>
}

const speechErrors: Record<string, string> = {
  'not-allowed': '마이크를 사용할 수 없습니다. 브라우저 설정에서 허용하거나 다른 방법으로 답해 주세요.', 'service-not-allowed': '이 기기에서는 음성 인식을 쓸 수 없습니다. 다른 방법으로 답해 주세요.',
  'no-speech': '소리가 들리지 않았어요. 버튼을 누르고 바로 말해 보세요.', network: '음성 인식에는 인터넷 연결이 필요합니다.', 'audio-capture': '마이크를 찾을 수 없습니다.'
}
export function Speak({ text, setText, onDone }: { text: string; setText: (t: string) => void; onDone?: () => void }) {
  const { settings } = useDoc()
  const [on, setOn] = useState(false), [error, setError] = useState('')
  const session = useRef<ReturnType<typeof listen> | null>(null)
  useEffect(() => () => session.current?.abort(), [])
  if (!settings.speech) return <div className="card consent">
    <p>말한 내용을 글자로 바꾸려면 브라우저의 음성 인식을 사용합니다. 브라우저에 따라 음성이 Google이나 Apple 서버로 전송될 수 있습니다. 이 앱은 녹음을 저장하지 않습니다.</p>
    <button type="button" className="primary" onClick={() => setSettings({ speech: true })}>동의하고 마이크 사용</button>
  </div>
  return <div className="speak">
    <button type="button" className={'round big mic' + (on ? ' on' : '')} aria-label={on ? '말하기 끝내기' : '말하기 시작'} onClick={() => {
      if (on) { session.current?.stop(); return }
      setError(''); setText(''); setOn(true)
      session.current = listen(setText, e => { setOn(false); if (e && e !== 'aborted') setError(speechErrors[e] ?? '인식하지 못했어요. 다시 시도해 주세요.') })
    }}><Icon name={on ? 'stop' : 'mic'} /></button>
    <p role="status" lang={text ? course.html : undefined}>{text || error || (on ? '듣고 있어요…' : `버튼을 누르고 ${course.name}로 말하세요.`)}</p>
    {onDone && text && !on && <Next onClick={onDone}>확인</Next>}
  </div>
}

// ── 역할극 ────────────────────────────────────────────────
export function Role({ lesson, onDone }: { lesson: Lesson; onDone: () => void }) {
  const mine = useMemo(() => {
    const has = (l: Line) => lesson.phrases.some(p => l.en.toLowerCase().includes(bare(p.en).toLowerCase()))
    const count = (w: 'A' | 'B') => lesson.lines.filter(l => l.who === w && has(l)).length
    return count('B') >= count('A') ? 'B' : 'A'
  }, [lesson])
  const [i, setI] = useState(0), [shown, setShown] = useState(false), [ready, setReady] = useState(false)
  const line = lesson.lines[i], myTurn = line?.who === mine
  useEffect(() => {
    if (!line || myTurn || !ready) return
    let live = true
    void play(voiceOf(line.who), line.en).then(r => setTimeout(() => { if (live && r !== 'stopped') setI(n => n + 1) }, 500))
    return () => { live = false; stop() }
  }, [i, ready])
  const next = (ok: boolean) => { score('S', ok); setShown(false); setI(i + 1) }
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { void end.current?.scrollIntoView({ block: 'nearest' }) }, [i, shown])
  if (!ready) return <><h2>역할극</h2><p className="scene">{lesson.scene}</p><p>상대가 먼저 말하면 듣고, 내 차례에는 한국어 단서를 보고 {course.name}로 말하세요. 뜻이 통하면 예시와 달라도 괜찮아요.</p>
    <Next onClick={() => setReady(true)}>역할극 시작</Next></>
  return <>
    <h2>역할극</h2>
    <ol className="talk">{lesson.lines.slice(0, i).map((l, k) => <li key={k} className={l.who === mine ? 'me' : 'them'}><Face who={l.who} /><span className="bubble" lang={course.html}><Say text={l.en} /></span></li>)}
      {line && !myTurn && <li className="them" data-on><Face who={line.who} talk /><span className="bubble" lang={course.html}><Say text={line.en} /></span></li>}
      {myTurn && <li className="me"><Face who={line.who} talk={shown} /><span className="bubble turn">{shown ? <span lang={course.html}><Say text={line.en} /></span> : <Note text={line.ko} />}</span></li>}
    </ol>
    <div ref={end} />
    {line && !myTurn && <p className="links"><button type="button" className="ghost" onClick={() => { stop(); setI(i + 1) }}>넘어가기</button></p>}
    {myTurn && !shown && <><p className="hint">내 차례예요. 소리 내어 말해 보세요.</p><Next onClick={() => { setShown(true); void play(voiceOf(line.who), line.en) }}>예시와 비교하기</Next></>}
    {myTurn && shown && <div className="dock two"><button type="button" onClick={() => next(false)}>어려웠어요</button><button type="button" className="primary" onClick={() => next(true)}>뜻이 통했어요</button></div>}
    {!line && <><p className="good" role="status">대화를 끝까지 마쳤어요.</p><Next onClick={onDone}>계속</Next></>}
  </>
}

// ── 읽기 ──────────────────────────────────────────────────
export function Read({ lesson, onDone }: { lesson: Lesson; onDone: () => void }) {
  const r = lesson.read!
  return <><h2>읽고 찾기</h2><div className="split"><article className="paper"><h3>{r.title}</h3><p lang={course.html}><Say text={r.text} /></p></article>
    <Choice quiz={r.quiz} onPick={ok => score('R', ok)} onNext={onDone} /></div></>
}

// ── 실전 과제: 먼저 답하고, 예시와 비교해 점검한 뒤, 원하면 고쳐 쓴다 ──
export function Mission({ lesson, onDone }: { lesson: Lesson; onDone: () => void }) {
  const m = lesson.mission, draft = 'haru-draft-' + lesson.id
  const [text, setText] = useState(() => { try { return sessionStorage.getItem(draft) ?? '' } catch { return '' } })
  const [mic, setMic] = useState(false), [open, setOpen] = useState(false), [ticks, setTicks] = useState<boolean[]>(m.checks.map(() => false))
  const [spokenOnly, setSpokenOnly] = useState(false)
  useEffect(() => { try { sessionStorage.setItem(draft, text) } catch { /* 저장 공간이 없어도 진행 */ } }, [text])
  function finish() {
    score(spokenOnly || mic ? 'S' : 'W', ticks.every(Boolean))
    try { sessionStorage.removeItem(draft) } catch { /* 무시 */ }
    onDone()
  }
  return <>
    <h2>실전 과제</h2>
    <p className="cue"><Note text={m.ko} /></p>
    {!open ? <>
      {mic ? <Speak text={text} setText={setText} /> : <textarea className="field" lang={course.html} aria-label={course.name + ' 답변'} rows={4} placeholder={course.name + '로 쓰거나, 소리 내어 말한 뒤 아래에서 비교하세요'} value={text} onChange={e => setText(e.target.value)} spellCheck={false} />}
      {canListen && <p className="links"><button type="button" className="ghost" onClick={() => setMic(!mic)}>{mic ? '글로 쓰기' : '마이크로 말하기'}</button></p>}
      <Next focus={false} onClick={() => { if (!words(text).length) setSpokenOnly(true); setOpen(true) }}>{words(text).length ? '예시와 비교하기' : '말했어요. 예시와 비교하기'}</Next>
    </> : <div className="split">
      <div>
        {words(text).length > 0 && <label className="mine"><small>내 답 (고쳐 써도 됩니다)</small><textarea className="field" lang={course.html} rows={3} value={text} onChange={e => setText(e.target.value)} spellCheck={false} /></label>}
        <div className="card"><small>예시 답안</small><p className="phrase small" lang={course.html}><Say text={m.sample} /></p><Sound voice="f" text={missionClip(lesson)} label="예시 듣기" /></div>
      </div>
      <fieldset className="checks"><legend>처음 답에 들어 있던 것을 표시하세요</legend>
        {m.checks.map((c, i) => <label key={c}><input type="checkbox" checked={ticks[i]} onChange={() => setTicks(ticks.map((t, k) => k === i ? !t : t))} /><span><Note text={c} /></span></label>)}</fieldset>
      <Next focus={false} onClick={finish}>수업 마치기</Next>
    </div>}
  </>
}
