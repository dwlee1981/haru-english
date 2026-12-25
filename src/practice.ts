// 수업 밖 연습의 규칙: 오늘 권할 연습, 약한 표현과 받아쓰기 문장 고르기, 마친 기록
import { prefix } from './course'
import { today, type Doc } from './doc'
import type { Level, NoteItem, PairSet, Topic } from './extra'
import { lang } from './lang'
import { lessonById, notes, pairSets, phraseById, topics } from './lessons'
import { nextLesson } from './steps'
import { trackLessons, trackNow, update } from './store'

const p = prefix[lang]
/** 받아쓰기와 따라 말하기는 항목이 따로 없으므로 언어마다 한 번호에 기록한다 */
export const dictationId = p + 'xd', shadowId = p + 'xs'
const practiceId = new RegExp(`^${p}([gvs]\\d+|x[ds])$`)

export const isDone = (d: Doc, id: string) => !!d.lessons[id]?.done
/** 연습을 마친 기록은 수업과 같은 자리에 담아, 동기화와 병합 규칙을 그대로 쓴다 */
export const mark = (id: string, done = true) => update(d => ({ ...d, lessons: { ...d.lessons, [id]: { step: 0, at: Date.now(), ...(done || isDone(d, id) ? { done: d.lessons[id]?.done ?? today() } : {}) } } }))
/** 오늘 마친 연습 수 */
export const doneToday = (d: Doc) => Object.entries(d.lessons).filter(([id, l]) => practiceId.test(id) && l.done && today(l.at) === today()).length

/** 지금 배우는 수업에 맞는 연습의 난도 */
export function levelNow(d: Doc): Level {
  const track = trackNow(d)
  if (track !== 'year') return track === 'low' ? '초급' : track === 'mid' ? '중급' : '고급'
  const week = nextLesson(d, trackLessons('year'))?.week ?? 52
  return week <= 16 ? '초급' : week <= 34 ? '중급' : '고급'
}
/** 지금 난도부터 위로, 그다음 아래 난도에서 아직 하지 않은 첫 항목 */
function open<T extends { id: string; level: Level }>(d: Doc, list: T[]): T | undefined {
  const from = list.findIndex(x => x.level === levelNow(d))
  return [...list.slice(from), ...list.slice(0, from)].find(x => !isDone(d, x.id))
}
export const nextNote = (d: Doc): NoteItem | undefined => open(d, notes)
export const nextTopic = (d: Doc): Topic | undefined => open(d, topics)
export const nextPair = (d: Doc): PairSet | undefined => pairSets.find(x => !isDone(d, x.id))
/** 가장 최근에 마친 수업. 내용을 아는 대화로 해야 따라 말하기의 효과가 크다. */
export const lastLesson = (d: Doc) => Object.entries(d.lessons).filter(([id, l]) => l.done && lessonById.has(id)).sort(([, a], [, b]) => b.at - a.at).map(([id]) => lessonById.get(id)!)[0]

/** 최근에 틀렸거나 아직 자리 잡지 않은 표현. 틀린 것, 덜 익은 것, 오래된 것 순서 */
export const weakCards = (d: Doc) => Object.entries(d.cards).filter(([id, c]) => phraseById.has(id) && (c.miss || c.streak < 1))
  .sort(([, a], [, b]) => Number(b.miss) - Number(a.miss) || a.streak - b.streak || a.at - b.at).map(([id]) => id)
/** 배운 문장. 단어 카드는 예문을 쓴다. */
export const heardLines = (d: Doc) => Object.keys(d.cards).flatMap(id => {
  const x = phraseById.get(id)
  return !x ? [] : id[1] === 'v' ? [{ voice: 'f' as const, text: x.swapEn, ko: x.swapKo }] : [{ voice: 'm' as const, text: x.en, ko: x.ko }, { voice: 'f' as const, text: x.swapEn, ko: x.swapKo }]
})
export function shuffle<T>(list: T[], random = Math.random): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] }
  return a
}

export type Tip = { title: string; about: string; path: string; time: string }
/** 오늘 권할 연습 하나. 날마다 종류가 바뀌고, 할 수 없는 종류는 다음 것으로 넘어간다. */
export function suggest(d: Doc, date = today()): Tip | undefined {
  const note = () => { const n = nextNote(d); return n && { title: `문형 · ${n.title}`, about: n.pattern, path: '/note/' + n.id, time: '3분' } }
  const word = () => { const t = nextTopic(d); return t && { title: `단어 · ${t.title}`, about: `${t.words.slice(0, 3).map(w => w.ko).join(', ')} 등 ${t.words.length}개`, path: '/word/' + t.id, time: '4분' } }
  const pair = () => { const s = nextPair(d); return s && { title: `소리 구별 · ${s.title}`, about: '비슷한 두 소리를 듣고 골라 봅니다', path: '/pair/' + s.id, time: '2분' } }
  const write = () => heardLines(d).length >= 6 ? { title: '받아쓰기', about: '배운 문장을 듣고 적어 봅니다', path: '/dictation', time: '3분' } : undefined
  const shadow = () => { const l = lastLesson(d); return l && { title: '따라 말하기', about: `‘${l.title}’ 대화를 한 문장씩 따라 말합니다`, path: '/shadow/' + l.id, time: '3분' } }
  const week = [note, word, shadow, note, pair, write, word], start = Math.round(Date.parse(date) / 864e5) % week.length
  for (let i = 0; i < week.length; i++) { const tip = week[(start + i) % week.length](); if (tip) return tip }
}
/** 지금 언어의 연습 진도 */
export const progressOf = (d: Doc) => [['문형 노트', notes], ['주제별 단어', topics], ['소리 구별', pairSets]].map(([name, list]) => { const l = list as { id: string }[]; return { name: name as string, done: l.filter(x => isDone(d, x.id)).length, all: l.length } })
