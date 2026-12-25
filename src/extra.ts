// 수업 밖의 연습 자료. 언어 폴더의 notes.txt(문형), words.txt(주제별 단어), pairs.txt(소리 구별)를 구조화한다.
// 번호는 파일 안의 순서로 정해지고 기록에 쓰이므로, 새 항목은 파일 끝에 더한다.
import { joinWords, prefix, type Lang, type Phrase, type Quiz, type Voice } from './course.ts'

export const levels = ['초급', '중급', '고급'] as const
export type Level = typeof levels[number]
/** 문형 하나. card는 복습에 넣는 표현으로, 첫 예문과 둘째 예문을 번갈아 묻는다. */
export type NoteItem = { id: string; level: Level; title: string; pattern: string; about: string; trap: string; examples: Phrase[]; quiz: Quiz; card: Phrase }
/** 주제 하나의 단어들. 단어의 swap에는 그 단어를 쓴 예문이 들어간다. */
export type Topic = { id: string; level: Level; title: string; words: Phrase[] }
export type Side = { text: string; reading: string; ko: string }
export type PairSet = { id: string; title: string; about: string; pairs: [Side, Side][] }
export type ExtraSource = { notes: string; words: string; pairs: string }
export type Extra = { notes: NoteItem[]; topics: Topic[]; pairSets: PairSet[] }

/** 한 줄씩 읽어 표시와 항목으로 나눈다. 항목이 모자라면 어디인지 알린다. */
function rows(name: string, source: string, sizes: Record<string, number>) {
  return source.split(/\r?\n/).flatMap((raw, i) => {
    const line = raw.trim()
    if (!line) return []
    const tag = line[0], f = line.slice(2).split('|').map(s => s.trim()), n = sizes[tag]
    if (!n || f.length < n || f.slice(0, n).some(s => !s)) throw Error(`${name}.txt ${i + 1}행: 항목이 부족하거나 알 수 없는 표시입니다 → ${line}`)
    return [{ tag, f }]
  })
}
const alts = (s = '') => s.split(';').map(x => x.trim()).filter(Boolean)
const levelOf = (s: string) => { const l = levels.find(x => x === s); if (!l) throw Error('레벨 이름이 아닙니다: ' + s); return l }

export function parseExtra(src: ExtraSource, lang: Lang): Extra {
  const p = prefix[lang], notes: NoteItem[] = [], topics: Topic[] = [], pairSets: PairSet[] = []
  for (const { tag, f } of rows('notes', src.notes, { N: 5, E: 2, Q: 4 })) {
    const note = notes.at(-1)
    if (tag === 'N') notes.push({ id: `${p}g${notes.length + 1}`, level: levelOf(f[0]), title: f[1], pattern: f[2], about: f[3], trap: f[4], examples: [], quiz: { q: '', options: [] }, card: null! })
    else if (!note) throw Error('notes.txt: 문형 제목보다 예문이 먼저 나왔습니다')
    else if (tag === 'Q') note.quiz = { q: f[0], options: f.slice(1) }
    else note.examples.push({ id: `${note.id}e${note.examples.length + 1}`, en: lang === 'en' ? f[0] : joinWords(f[0]), words: f[0].split(' '), ko: f[1], note: note.pattern, swapKo: '', swapEn: '', alts: alts(f[2]) })
  }
  for (const n of notes) {
    const [a, b] = n.examples
    if (n.examples.length !== 4 || n.quiz.options.length !== 3) throw Error(`notes.txt: 예문 4개와 문제 1개가 필요합니다 → ${n.title}`)
    n.card = { ...a, id: n.id, note: `${n.title}: ${n.pattern}`, swapKo: b.ko, swapEn: b.en }
  }
  for (const { tag, f } of rows('words', src.words, { T: 2, V: 4 })) {
    const topic = topics.at(-1)
    if (tag === 'T') topics.push({ id: `${p}v${topics.length + 1}`, level: levelOf(f[0]), title: f[1], words: [] })
    else if (!topic) throw Error('words.txt: 주제보다 단어가 먼저 나왔습니다')
    else topic.words.push({ id: `${topic.id}n${topic.words.length + 1}`, en: f[0], words: [f[0]], ko: f[1], note: f[2], swapKo: f[3], swapEn: f[2], alts: alts(f[4]) })
  }
  for (const { tag, f } of rows('pairs', src.pairs, { S: 2, P: 6 })) {
    const side = (i: number): Side => ({ text: f[i], reading: f[i + 1] === '-' ? '' : f[i + 1], ko: f[i + 2] })
    if (tag === 'S') pairSets.push({ id: `${p}s${pairSets.length + 1}`, title: f[0], about: f[1], pairs: [] })
    else pairSets.at(-1)!.pairs.push([side(0), side(3)])
  }
  return { notes, topics, pairSets }
}

/** 복습 카드가 될 수 있는 표현 */
export const cardsOf = (x: Extra) => [...x.notes.map(n => n.card), ...x.topics.flatMap(t => t.words)]
/** 읽기가 필요한 문장. 수업의 문장 뒤에 이 순서로 이어 적는다. */
export const extraTexts = (x: Extra) => [...x.notes.flatMap(n => n.examples), ...x.topics.flatMap(t => t.words)].flatMap(p => [p.en, p.swapEn, ...p.alts]).filter(Boolean)

export const noteClips = (n: NoteItem) => n.examples.map((e, i) => [i === 1 ? 'f' : 'm', e.en] as [Voice, string])
export const topicClips = (t: Topic) => t.words.flatMap(w => [['m', w.en], ['f', w.swapEn]] as [Voice, string][])
/** 소리 구별은 목소리가 달라도 알아듣도록 두 목소리로 들려준다 */
export const pairClips = (s: PairSet) => s.pairs.flat().flatMap(x => [['f', x.text], ['m', x.text]] as [Voice, string][])
export const extraClips = (x: Extra) => [...x.notes.flatMap(noteClips), ...x.topics.flatMap(topicClips), ...x.pairSets.flatMap(pairClips)]
