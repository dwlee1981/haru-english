import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { clipName, clipsOf } from '../src/course'
import { check, similarity } from '../src/grade'
import { lessons, plan, weeks } from '../src/lessons'
import { stepsOf } from '../src/steps'

test('주차와 수업 수가 과정표와 맞는다', () => {
  expect(plan).toHaveLength(52)
  weeks.forEach((w, i) => { expect(w.week).toBe(i + 1); expect(w.lessons, `w${w.week}`).toHaveLength(7); expect(w.title).toBe(plan[i].goal); expect(w.unit).toBe(plan[i].unit) })
})
test.each(lessons)('$id $title', l => {
  expect(l.lines.length).toBeGreaterThanOrEqual(4)
  expect(l.quiz.options.length).toBe(3); expect(new Set(l.quiz.options).size).toBe(3)
  expect(l.phrases.length).toBe(l.day === 7 ? 0 : 3)
  expect(l.mission.checks.length).toBeGreaterThanOrEqual(2)
  expect(l.mission.sample).toMatch(/[A-Za-z]/)
  if (l.day === 4 || l.day === 7) { expect(l.read).toBeTruthy(); expect(new Set(l.read!.quiz.options).size).toBe(3) }
  const talk = l.lines.map(x => x.en).join(' ')
  for (const p of l.phrases) {
    expect(similarity(p.en, talk) > 0 && l.lines.some(x => x.en.toLowerCase().includes(p.en.toLowerCase().replace(/[.!?]$/, ''))), `대화에 없는 표현: ${p.en}`).toBe(true)
    expect(p.swapEn).not.toBe(p.en)
    // 한글 단서에 영어 답이 드러나지 않아야 한다
    expect(p.swapKo.includes(p.swapEn)).toBe(false)
    for (const a of [p.en, ...p.alts]) expect(check(a, [p.en, ...p.alts])).toBe('right')
  }
  // 대본에 중복된 정답 보기나 깨진 문자가 없어야 한다
  expect(JSON.stringify(l)).not.toMatch(/\uFFFD/)
  expect(stepsOf(l, lessons).length).toBeGreaterThanOrEqual(8)
})
test('같은 표현을 두 번 가르치지 않는다', () => {
  const all = lessons.flatMap(l => l.phrases.map(p => p.en.toLowerCase().replace(/[.!?]$/, '')))
  expect(all.filter((p, i) => all.indexOf(p) !== i)).toEqual([])
})
test('본문과 화면의 모든 글자가 내장 글꼴에 있다', () => {
  const has = new Set(readFileSync('src/fonts/chars.txt', 'utf8'))
  const text = readdirSync('src/content').filter(f => f.endsWith('.txt')).map(f => 'src/content/' + f).concat(readdirSync('src').filter(f => /\.tsx?$/.test(f)).map(f => 'src/' + f)).map(f => readFileSync(f, 'utf8')).join('')
  expect([...new Set(text)].filter(c => /[가-힣]/.test(c) && !has.has(c))).toEqual([])
})
test('모든 문장에 음원이 있고 쓰지 않는 음원이 없다', () => {
  const need = new Set(lessons.flatMap(l => clipsOf(l).map(([v, t]) => clipName(v, t) + '.mp3')))
  expect([...need].filter(f => !existsSync('public/audio/' + f))).toEqual([])
  expect(readdirSync('public/audio').filter(f => !need.has(f))).toEqual([])
})
