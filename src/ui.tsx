import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { play, stop } from './audio'
import { hanOf, type Quiz, type Voice } from './course'
import { bitsOf, romaji, sound } from './kana'
import { course, lang } from './lang'
import { pinyin } from './lessons'
import { useDoc } from './store'

const paths = {
  play: 'M8 5v14l11-7z', stop: 'M7 7h10v10H7z', mic: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zm6-3a6 6 0 0 1-12 0H4a8 8 0 0 0 7 7.9V22h2v-2.1A8 8 0 0 0 20 12z',
  back: 'M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z', check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z',
  today: 'M12 3 3 10.5V21h6v-6h6v6h6V10.5z', course: 'M4 5h16v3H4zm0 5.5h16v3H4zM4 16h10v3H4z',
  drill: 'M2 10h2v4H2zm3-3h3v10H5zm4 4h6v2H9zm7-4h3v10h-3zm4 3h2v4h-2z', review: 'M12 5V1L6 6l6 5V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z', growth: 'M4 19h16v2H4zM5 11h3v6H5zm5.5-4h3v10h-3zM16 3h3v14h-3z',
  gear: 'M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.3 7.3 0 0 0-1.7-1L15 3.5h-4L10.6 6a7.3 7.3 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1c.5.4 1.1.7 1.7 1l.4 2.5h4l.4-2.5c.6-.3 1.2-.6 1.7-1l2.4 1 2-3.4zM13 15.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4z'
}
export const Icon = ({ name }: { name: keyof typeof paths }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>

/** 대화하는 두 친구. A는 여자 목소리, B는 남자 목소리다. 그림일 뿐이므로 화면 낭독기에는 숨긴다 */
export const Face = ({ who, talk = false, on = false }: { who: 'A' | 'B'; talk?: boolean; on?: boolean }) => <svg className={'face ' + who.toLowerCase() + (on ? ' on' : '')} viewBox="0 0 100 100" aria-hidden="true">
  <circle className="skin" cx="50" cy="50" r="49" />
  <path className="hair" d={who === 'A' ? 'M3 39C8 10 32 1 51 1c26 0 43 17 47 40C76 39 63 31 57 20 46 34 26 41 3 39z' : 'M7 28C19 7 36 1 50 1s31 6 43 27C70 20 30 20 7 28z'} />
  <circle className="ink" cx={who === 'A' ? 40 : 32} cy="47" r="5" /><circle className="ink" cx={who === 'A' ? 68 : 60} cy="47" r="5" />
  {talk ? <ellipse className="ink" cx={who === 'A' ? 54 : 46} cy="68" rx="9" ry="10" /> : <path className="smile" d={who === 'A' ? 'M42 64q12 12 24 0' : 'M34 64q12 12 24 0'} />}
</svg>

/** 배우는 언어의 문장. 중국어는 글자마다 병음을 얹고, 문장부호는 앞 글자와 떨어지지 않게 묶는다. from~to로 일부만 보일 수 있다. */
type Part = { text: string; from?: number; to?: number }
export const Say = (p: Part) => lang === 'ja' ? <SayJa {...p} /> : <SayZh {...p} />
function SayZh({ text, from = 0, to = text.length }: Part) {
  const py = pinyin.get(text)
  if (!py) return <>{text.slice(from, to)}</>
  const out: { c: string; tail: string; py?: string }[] = []
  let k = 0;
  [...text].forEach((c, i) => {
    const sound = hanOf(c).length ? py[k++] : undefined
    if (i < from || i >= to) return
    const last = out.at(-1)
    if (last && /[。？！，、：；”’）…]/.test(c)) last.tail += c
    else if (!sound && last && !last.py && !last.tail) last.c += c
    else out.push({ c, tail: '', py: sound })
  })
  return <>{out.map((x, i) => x.py ? <span key={i} className="han"><ruby>{x.c}<rt aria-hidden="true">{x.py}</rt></ruby>{x.tail}</span> : <span key={i}>{x.c + x.tail}</span>)}</>
}
/** 일본어 문장. 설정에 따라 한자 위에 후리가나를, 또는 단어 위에 로마자를 얹는다. */
function SayJa({ text, from = 0, to = text.length }: Part) {
  const { settings } = useDoc(), line = pinyin.get(text)?.[0]
  if (!line || settings.yomi === 'none') return <>{text.slice(from, to)}</>
  const out: { t: string; tail: string; r?: string }[] = []
  const push = (t: string, r?: string) => {
    const body = t.replace(/[。、？！」』）…]+$/, ''), tail = t.slice(body.length), last = out.at(-1)
    if (!body && last) last.tail += tail
    else if (!r && last && !last.r && !last.tail) { last.t += body; last.tail = tail }
    else out.push({ t: body, tail, r })
  }
  let at = 0
  for (const word of bitsOf(line)) {
    // 원문과 자리를 맞춰 from~to에 걸친 부분만 남긴다
    const bits = word.flatMap(b => {
      const start = at, end = at += b.t.length
      if (end <= from || start >= to) return []
      return [b.y ? b : { ...b, t: b.t.slice(Math.max(0, from - start), to - start) }]
    })
    if (!bits.length) continue
    if (settings.yomi === 'romaji') {
      const t = bits.map(b => b.t).join(''), r = romaji(sound(bits)).replace(/[^a-zāīūēō'\- ]/gi, '')
      push(t, /[ぁ-ヺ一-鿿々〇]/.test(t) ? r : undefined)
    } else for (const b of bits) push(b.t, b.y)
  }
  return <>{out.map((x, i) => x.r ? <span key={i} className="han"><ruby>{x.t}<rt aria-hidden="true">{x.r}</rt></ruby>{x.tail}</span> : <span key={i}>{x.t + x.tail}</span>)}</>
}
/** 한국어 설명 속의 한자와 가나를 배우는 말의 글꼴로 보인다 */
export const Note = ({ text }: { text: string }) => lang === 'en' ? <>{text}</>
  : <>{text.split(lang === 'ja' ? /([\u3040-\u30ff\u4e00-\u9fff々〇]+)/ : /([\u4e00-\u9fff]+)/).map((s, i) => i % 2 ? <span key={i} lang={course.html}>{s}</span> : s)}</>

export function Sound({ voice, text, label = '듣기', auto = false, big = false }: { voice: Voice; text: string; label?: string; auto?: boolean; big?: boolean }) {
  const { settings } = useDoc()
  const [on, setOn] = useState(false), [failed, setFailed] = useState(false)
  const alive = useRef(true)
  async function run(slow: boolean) {
    if (on) { stop(); return }
    setOn(true); setFailed(false)
    const r = await play(voice, text, slow)
    if (alive.current) { setOn(false); setFailed(r === 'error') }
  }
  useEffect(() => {
    alive.current = true
    if (auto) void run(settings.slow)
    return () => { alive.current = false; stop() }
  }, [voice, text])
  return <span className="sound">
    <button type="button" className={big ? 'round big' : 'round'} aria-label={on ? '멈추기' : label} onClick={() => run(settings.slow)}><Icon name={on ? 'stop' : 'play'} /></button>
    {big && <button type="button" className="ghost" onClick={() => run(true)} disabled={on}>천천히</button>}
    {failed && <small role="status">소리를 재생할 수 없습니다.</small>}
  </span>
}

/** 보기를 섞어 보여주고 첫 선택만 결과로 넘긴다 */
export function Choice({ quiz, onPick, onNext, nextLabel = '계속', lang }: { quiz: Quiz; onPick: (ok: boolean) => void; onNext?: () => void; nextLabel?: string; lang?: string }) {
  const order = useMemo(() => {
    const a = quiz.options.map((_, i) => i)
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] }
    return a
  }, [quiz])
  const [picked, setPicked] = useState<number | null>(null)
  return <div className="quiz">
    <p className="ask"><Note text={quiz.q} /></p>
    <div className="options">{order.map(i => {
      const state = picked === null ? '' : i === 0 ? 'right' : i === picked ? 'wrong' : 'dim'
      return <button key={i} type="button" lang={lang} className={'option ' + state} aria-disabled={picked !== null} onClick={() => {
        if (picked !== null) return
        setPicked(i); onPick(i === 0)
      }}>{lang ? <Say text={quiz.options[i]} /> : <Note text={quiz.options[i]} />}{state === 'right' && <b> 정답</b>}{state === 'wrong' && <b> 내 선택</b>}</button>
    })}</div>
    {picked !== null && <p role="status" className={picked === 0 ? 'good' : 'bad'}>{picked === 0 ? '맞았어요.' : '아쉬워요. 정답을 확인하세요.'}</p>}
    {picked !== null && onNext && <Next onClick={onNext}>{nextLabel}</Next>}
  </div>
}

/** 화면 아래에 고정되는 주 버튼. 나타나면 초점을 받아 Enter로 이어갈 수 있다 */
export function Next({ onClick, children, focus = true, disabled = false }: { onClick: () => void; children: ReactNode; focus?: boolean; disabled?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (focus) ref.current?.focus({ preventScroll: true }) }, [])
  return <div className="dock"><button ref={ref} type="button" className="primary" onClick={onClick} disabled={disabled}>{children}</button></div>
}
export const minutes = (s: number) => s < 60 ? (s ? '1분 미만' : '0분') : Math.floor(s / 60) + '분'
