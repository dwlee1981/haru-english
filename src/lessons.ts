import { parseWeek, textsOf, trackOf, type Lang, type Lesson, type Phrase, type Track } from './course'
import { cardsOf, extraTexts, parseExtra, type ExtraSource } from './extra'
import { lang } from './lang'

type Source = { files: Record<string, string>; outline?: string[][]; pinyin: string; extra: ExtraSource }
export function build({ files, outline, pinyin, extra }: Source, lang: Lang) {
  const all = Object.entries(files)
    .map(([path, text]) => { const week = Number(/w(\d+)\.txt$/.exec(path)![1]); return parseWeek(text, week, lang) })
    .sort((a, b) => a.week - b.week)
  const lessons: Lesson[] = all.flatMap(w => w.lessons), weeks = all.filter(w => trackOf(w.week) === 'year')
  const more = parseExtra(extra, lang)
  const lines = pinyin.trim().split(/\r?\n/)
  return {
    /** 문형 노트, 주제별 단어, 소리 구별 */
    ...more,
    /** 52주 과정의 주 */
    weeks,
    /** 52주 과정과 레벨 과정의 모든 수업 */
    lessons,
    weekOf: new Map(all.map(w => [w.week, w])),
    inTrack: (t: Track) => all.filter(w => trackOf(w.week) === t),
    lessonById: new Map(lessons.map(l => [l.id, l])),
    phraseById: new Map<string, Phrase>([...lessons.flatMap(l => l.phrases), ...cardsOf(more)].map(p => [p.id, p])),
    plan: outline ? outline.map((r, i) => ({ week: i + 1, unit: r[1], goal: r[2], output: r[4] })) : weeks.map(w => ({ week: w.week, unit: w.unit, goal: w.title, output: w.about })),
    /** 문장 → 한자마다의 병음. 일본어는 읽기를 적은 문장 하나가 들어 있고(kana.ts), 영어 과정에서는 비어 있다. */
    pinyin: new Map(pinyin ? textsOf(lessons, extraTexts(more)).map((t, i) => [t, lang === 'ja' ? [lines[i] ?? ''] : (lines[i] ?? '').split(' ')] as const) : [])
  }
}
// 배우는 과정의 본문만 내려받는다
const source: Source = lang === 'zh' ? (await import('./content/zh/index')).default : lang === 'ja' ? (await import('./content/ja/index')).default : (await import('./content/en')).default
export const { weeks, weekOf, inTrack, lessons, lessonById, phraseById, plan, pinyin, notes, topics, pairSets } = build(source, lang)
