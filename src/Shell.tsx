import { useEffect, useRef, useState, type ReactNode } from 'react'
import { unlock } from './audio'
import { today } from './doc'
import { go } from './route'
import type { Step } from './steps'
import { tally, totalOf, useDoc } from './store'
import { Face, Icon, minutes, Next } from './ui'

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

export type Tone = 'sky' | 'sun' | 'pink' | 'mint'
/** 단계의 성격을 바탕색으로 보여 준다: 듣기·역할극 하늘, 새 표현 노랑, 떠올리기 분홍, 읽기·과제 연두 */
export const tones: Record<Step['kind'], Tone> = { listen: 'sky', learn: 'sun', recall: 'pink', role: 'sky', read: 'mint', mission: 'mint' }
export function Ground({ tone, children, ...rest }: { tone: Tone; children: ReactNode; onPointerDown?: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { // 휴대폰 상태 표시줄도 같은 색으로
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')], before = metas.map(m => m.content)
    const color = getComputedStyle(ref.current!).backgroundColor
    metas.forEach(m => { m.content = color })
    return () => metas.forEach((m, i) => { m.content = before[i] })
  }, [tone])
  return <div ref={ref} className="session" data-tone={tone} {...rest}>{children}</div>
}
export const Cheer = () => <div className="cheer"><Face who="A" talk /><Face who="B" talk /></div>

export function Shell({ title, tone, value, total, children }: { title: string; tone: Tone; value: number; total: number; children: ReactNode }) {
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

export const Missing = ({ children = '수업을 찾을 수 없습니다' }: { children?: ReactNode }) => <Ground tone="mint"><main className="stage"><h2>{children}</h2><Next onClick={() => go('/')}>오늘 화면으로</Next></main></Ground>
