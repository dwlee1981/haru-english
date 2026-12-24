import { parseWeek, type Lesson, type Phrase } from './course'
import outline from './content/year.json'

const files = import.meta.glob<string>('./content/w*.txt', { eager: true, query: '?raw', import: 'default' })
export const weeks = Object.entries(files)
  .map(([path, text]) => parseWeek(text, Number(/w(\d+)\.txt$/.exec(path)![1])))
  .sort((a, b) => a.week - b.week)
export const lessons: Lesson[] = weeks.flatMap(w => w.lessons)
export const lessonById = new Map(lessons.map(l => [l.id, l]))
export const phraseById = new Map<string, Phrase>(lessons.flatMap(l => l.phrases.map(p => [p.id, p] as const)))
export const plan = (outline as string[][]).map((r, i) => ({ week: i + 1, unit: r[1], goal: r[2], input: r[3], output: r[4], check: r[5] }))
