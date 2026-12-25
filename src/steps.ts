import type { Lesson, Phrase } from './course'
import type { Doc } from './doc'

export type Step =
  | { kind: 'listen' } | { kind: 'learn'; phrase: Phrase } | { kind: 'recall'; phrase: Phrase }
  | { kind: 'role' } | { kind: 'read' } | { kind: 'mission' }

/** 수업을 작은 단계로 나눈다. 순서가 고정되어 있어 단계 번호만 저장해도 같은 자리에서 이어진다. */
export function stepsOf(l: Lesson, all: Lesson[]): Step[] {
  const steps: Step[] = [{ kind: 'listen' }]
  if (l.phrases.length) {
    // 바로 따라 하지 않고 다른 표현을 거친 뒤 떠올리도록 섞는다.
    steps.push(...l.phrases.map(phrase => ({ kind: 'learn' as const, phrase })), ...l.phrases.map(phrase => ({ kind: 'recall' as const, phrase })), { kind: 'role' })
  } else {
    all.filter(x => x.week === l.week && x.phrases.length).forEach((x, i) => steps.push({ kind: 'recall', phrase: x.phrases[(i * 2) % x.phrases.length] }))
  }
  if (l.read) steps.push({ kind: 'read' })
  steps.push({ kind: 'mission' })
  return steps
}

/** 오늘 이어서 할 수업(all은 52주나 한 레벨의 수업): 하다 만 수업 → 시작 위치 이후 첫 미완료 → 처음부터 첫 미완료 */
export function nextLesson(doc: Doc, all: Lesson[]): Lesson | undefined {
  const open = all.filter(l => !doc.lessons[l.id]?.done)
  const half = open.filter(l => (doc.lessons[l.id]?.step ?? 0) > 0).sort((a, b) => doc.lessons[b.id].at - doc.lessons[a.id].at)[0]
  if (half) return half
  const start = Math.max(0, all.findIndex(l => [doc.settings.start, doc.settings.startZh, doc.settings.startJa].includes(l.id)))
  return open.find(l => all.indexOf(l) >= start) ?? open[0]
}
/** 복습은 한 번에 12개씩 끊어서 한다 */
export const reviewSet = 12
/** 하루에 권하는 복습 수. 매일 새 표현 3개를 배우면 하루 20~27개가 돌아오므로, 20분 목표에서 거의 밀리지 않는 값이다. */
export const reviewDaily = (goal: number) => goal === 10 ? 12 : goal === 20 ? 24 : 36
