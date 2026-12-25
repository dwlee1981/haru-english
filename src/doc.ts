import type { Lang, Track } from './course'

// 학습 기록 문서. 세 과정의 기록을 함께 담고, 수업 번호 앞 글자(w·z·j)로 구분한다. 기기마다 따로 학습해도 merge 한 번으로 손실 없이 합쳐지도록 설계했다.
export type Card = { due: string; streak: number; miss: boolean; at: number }
export type Skill = 'L' | 'R' | 'S' | 'W'
/** 기기별 하루 누계. 값이 늘기만 하므로 병합할 때 큰 값을 택하면 된다. */
export type Tally = { s: number; done: number; rev: number } & Record<Skill, [ok: number, total: number]>
export type LessonState = { step: number; done?: string; at: number }
export type Settings = { goal: 10 | 20 | 30; input: Input; slow: boolean; speech: boolean; start: string; startZh?: string; startJa?: string; noPinyin?: boolean; yomi?: Yomi; tracks?: Partial<Record<Lang, Track>>; at: number }
/** 일본어 읽기 표시. 정하지 않으면 후리가나 */
export type Yomi = 'romaji' | 'none'
export type Input = 'type' | 'speak' | 'think'
export type Doc = {
  v: 2; epoch: number; settings: Settings
  lessons: Record<string, LessonState>; cards: Record<string, Card>
  days: Record<string, Record<string, Tally>>
}

const DAY = 86400000
export const today = (now = Date.now()) => new Date(now + 9 * 3600000).toISOString().slice(0, 10)
export const addDays = (date: string, n: number) => new Date(Date.parse(date + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10)

export const emptyTally = (): Tally => ({ s: 0, done: 0, rev: 0, L: [0, 0], R: [0, 0], S: [0, 0], W: [0, 0] })
export const emptyDoc = (epoch = 0): Doc => ({
  v: 2, epoch, settings: { goal: 20, input: 'type', slow: false, speech: false, start: '', at: 0 }, lessons: {}, cards: {}, days: {}
})

// ── 복습 규칙 ──────────────────────────────────────────────
export type Result = 'ok' | 'hint' | 'miss'
/** 기억할수록 약 2.5배씩 늘어나는 간격(일) */
export const gaps = [1, 3, 8, 20, 50, 120, 240]
export function learn(old: Card | undefined, result: Result, now = Date.now()): Card {
  const date = today(now)
  // 이미 배운 표현을 수업에서 다시 본 경우, 틀렸을 때만 일정을 당긴다.
  if (old && result === 'ok') return old
  return { due: addDays(date, 1), streak: 0, miss: result !== 'ok', at: now }
}
export function review(old: Card, result: Result, now = Date.now()): Card {
  const date = today(now)
  if (result === 'ok') {
    if (old.due > date) return old // 미리 연습한 것으로 간격을 늘리지 않는다
    const streak = old.streak + 1
    return { due: addDays(date, gaps[Math.min(streak, gaps.length - 1)]), streak, miss: false, at: now }
  }
  // 힌트를 봤다면 한 단계, 틀렸다면 절반을 낮춘다. 오래 기억한 표현은 다시 익히는 것도 빨라 처음으로 되돌리지 않는다.
  return { due: addDays(date, 1), streak: result === 'hint' ? Math.max(0, old.streak - 1) : old.streak >> 1, miss: result === 'miss', at: now }
}
export const dueCards = (doc: Doc, date = today()) => Object.entries(doc.cards)
  .filter(([, c]) => c.due <= date)
  .sort(([x, a], [y, b]) => Number(b.miss) - Number(a.miss) || a.due.localeCompare(b.due) || x.localeCompare(y))
  .map(([id]) => id)

// ── 집계 ──────────────────────────────────────────────────
const skills: Skill[] = ['L', 'R', 'S', 'W']
/** 하루 누계도 과정마다 따로 센다. 영어가 아니면 기기 이름 뒤에 표시를 붙여 저장한다. */
export const tallyKey = (device: string, lang: Lang) => lang === 'en' ? device : device + ':' + lang
export function dayTotal(doc: Doc, date: string, lang: Lang = 'en'): Tally {
  const sum = emptyTally()
  for (const [key, t] of Object.entries(doc.days[date] ?? {})) {
    if ((/:(zh|ja)$/.exec(key)?.[1] ?? 'en') !== lang) continue
    sum.s += t.s; sum.done += t.done; sum.rev += t.rev
    for (const k of skills) { sum[k][0] += t[k][0]; sum[k][1] += t[k][1] }
  }
  return sum
}
export function bump(doc: Doc, device: string, change: (t: Tally) => void, date = today()): Doc {
  const t = structuredClone(doc.days[date]?.[device] ?? emptyTally())
  change(t)
  return { ...doc, days: { ...doc.days, [date]: { ...doc.days[date], [device]: t } } }
}

// ── 병합 ──────────────────────────────────────────────────
function mergeMap<T>(a: Record<string, T>, b: Record<string, T>, pick: (x: T, y: T) => T) {
  const out: Record<string, T> = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = k in out ? pick(out[k], v) : v
  return out
}
// 같은 시각에 생긴 충돌도 어느 기기에서 병합하든 같은 결과가 나와야 한다.
const newer = <T extends { at: number }>(x: T, y: T) =>
  x.at !== y.at ? (x.at > y.at ? x : y) : (stable(x) >= stable(y) ? x : y)
export function merge(a: Doc, b: Doc): Doc {
  if (a.epoch !== b.epoch) return a.epoch > b.epoch ? a : b // 전체 초기화가 이전 기록을 이긴다
  const pair = (x: [number, number], y: [number, number]): [number, number] => {
    if (x[1] !== y[1]) return x[1] > y[1] ? x : y
    return x[0] >= y[0] ? x : y
  }
  return {
    v: 2, epoch: a.epoch, settings: newer(a.settings, b.settings),
    lessons: mergeMap(a.lessons, b.lessons, (x, y) => {
      const done = [x.done, y.done].filter((d): d is string => !!d).sort()[0]
      const n = newer(x, y)
      return done ? { ...n, done } : n
    }),
    cards: mergeMap(a.cards, b.cards, newer),
    days: mergeMap(a.days, b.days, (x, y) => mergeMap(x, y, (t, u) => ({
      s: Math.max(t.s, u.s), done: Math.max(t.done, u.done), rev: Math.max(t.rev, u.rev),
      L: pair(t.L, u.L), R: pair(t.R, u.R), S: pair(t.S, u.S), W: pair(t.W, u.W)
    })))
  }
}
/** 키 순서와 무관한 비교용 문자열 */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(stable).join() + ']'
  if (v && typeof v === 'object') return '{' + Object.entries(v).filter(([, x]) => x !== undefined).sort(([x], [y]) => x < y ? -1 : 1).map(([k, x]) => JSON.stringify(k) + ':' + stable(x)).join() + '}'
  return JSON.stringify(v) ?? 'null'
}

// ── 외부 데이터 검사 ──────────────────────────────────────
type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {}
const num = (v: unknown, max = Number.MAX_SAFE_INTEGER) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), max) : 0
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))

/** 서버나 파일에서 읽은 값을 안전한 문서로 바꾼다. 알아볼 수 없으면 null */
export function toDoc(raw: unknown, legacyIds?: { lessons: string[]; phrase: (en: string) => string | undefined }): Doc | null {
  const r = obj(raw)
  if (r.v !== 2) {
    // 이전 버전(완료 수업 수 + 문장별 카드)을 새 형식으로 옮긴다.
    if (!legacyIds || typeof r.day !== 'number' || !r.cards) return null
    const out = emptyDoc()
    legacyIds.lessons.slice(0, num(r.day, 28)).forEach(id => { out.lessons[id] = { step: 0, done: isDate(r.date) ? r.date : today(), at: 1 } })
    for (const [en, c] of Object.entries(obj(r.cards))) {
      const id = legacyIds.phrase(en), card = obj(c)
      if (id && isDate(card.due)) out.cards[id] = { due: card.due, streak: num(card.streak, 99), miss: card.missed === true, at: 1 }
    }
    if (isDate(r.date) && num(r.seconds)) out.days[r.date] = { v1: { ...emptyTally(), s: num(r.seconds, 86400) } }
    return out
  }
  const out = emptyDoc(num(r.epoch)), s = obj(r.settings)
  out.settings = {
    goal: ([10, 20, 30] as const).find(g => g === s.goal) ?? 20,
    input: (['type', 'speak', 'think'] as const).find(i => i === s.input) ?? 'type',
    slow: s.slow === true, speech: s.speech === true, start: typeof s.start === 'string' ? s.start.slice(0, 12) : '', at: num(s.at),
    ...(typeof s.startZh === 'string' && s.startZh ? { startZh: s.startZh.slice(0, 12) } : {}), ...(typeof s.startJa === 'string' && s.startJa ? { startJa: s.startJa.slice(0, 12) } : {}), ...(s.yomi === 'romaji' || s.yomi === 'none' ? { yomi: s.yomi } : {}), ...(s.noPinyin === true ? { noPinyin: true } : {})
  }
  const chosen = Object.entries(obj(s.tracks)).filter(([l, t]) => ['en', 'zh', 'ja'].includes(l) && ['low', 'mid', 'high'].includes(t as string))
  if (chosen.length) out.settings.tracks = Object.fromEntries(chosen)
  for (const [id, v] of Object.entries(obj(r.lessons))) {
    const l = obj(v)
    out.lessons[id] = { step: num(l.step, 99), at: num(l.at), ...(isDate(l.done) ? { done: l.done } : {}) }
  }
  for (const [id, v] of Object.entries(obj(r.cards))) {
    const c = obj(v)
    if (isDate(c.due)) out.cards[id] = { due: c.due, streak: num(c.streak, 99), miss: c.miss === true, at: num(c.at) }
  }
  for (const [date, devices] of Object.entries(obj(r.days))) {
    if (!isDate(date)) continue
    out.days[date] = {}
    for (const [dev, v] of Object.entries(obj(devices))) {
      const t = obj(v), pair = (k: Skill): [number, number] => {
        const p = Array.isArray(t[k]) ? t[k] as unknown[] : []
        const total = num(p[1]); return [num(p[0], total), total]
      }
      out.days[date][dev] = { s: num(t.s, 86400), done: num(t.done), rev: num(t.rev), L: pair('L'), R: pair('R'), S: pair('S'), W: pair('W') }
    }
  }
  return out
}
