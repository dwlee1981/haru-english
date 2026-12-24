import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { clipName, clipsOf, hanOf, type Lesson } from '../src/course'
import en from '../src/content/en'
import zh from '../src/content/zh/index'
import { sounds } from '../src/content/zh/sounds'
import { check, similarity } from '../src/grade'
import { missing, spell } from '../src/grade-zh'
import { build } from '../src/lessons'
import { stepsOf } from '../src/steps'

const { lessons, plan, weeks } = build(en, 'en'), china = build(zh, 'zh')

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
test('중국어 과정도 52주이고 영어 과정과 단원 구성이 같다', () => {
  expect(china.weeks).toHaveLength(52)
  china.weeks.forEach((w, i) => { expect(w.week).toBe(i + 1); expect(w.unit).toBe(weeks[i].unit); expect(w.lessons).toHaveLength(7) })
  expect(china.lessons.map(l => stepsOf(l, china.lessons).map(s => s.kind).join())).toEqual(lessons.map(l => stepsOf(l, lessons).map(s => s.kind).join()))
})
const grade = (answer: string, targets: string[]) => check(answer, targets, false, 'zh', china.pinyin)
const bare = (s: string) => s.replace(/[。？！]$/, '')
test.each(china.lessons)('$id $title', l => {
  expect(l.lines.length).toBeGreaterThanOrEqual(4)
  expect(new Set(l.quiz.options).size).toBe(3)
  expect(l.phrases.length).toBe(l.day === 7 ? 0 : 3)
  expect(l.mission.checks.length).toBeGreaterThanOrEqual(2)
  if (l.day === 4 || l.day === 7) { expect(l.read).toBeTruthy(); expect(new Set(l.read!.quiz.options).size).toBe(3) }
  for (const p of l.phrases) {
    expect(l.lines.some(x => x.en.includes(bare(p.en))), `대화에 없는 표현: ${p.en}`).toBe(true)
    // 바꿔 말하기의 답이 바탕 표현이나 한국어 단서와 같으면 연습이 되지 않는다
    expect(grade(p.en, [p.swapEn]), `${p.en} = ${p.swapEn}`).not.toBe('right')
    expect(p.swapKo.includes(p.swapEn)).toBe(false)
    for (const a of [p.en, ...p.alts]) expect(grade(a, [p.en, ...p.alts])).toBe('right')
    // 단어를 이으면 원래 문장이 되어야 하고, 병음으로 답해도 맞아야 한다
    expect(p.words.join('').replace(/ /g, '')).toBe(p.en.replace(/ /g, ''))
    for (const t of [p.en, p.swapEn]) { expect(grade(spell(t, china.pinyin.get(t)), [t])).toBe('right'); expect(missing('没', t).map(x => x.text).join('')).toHaveLength(t.length) }
  }
  const chinese = [...l.lines.map(x => x.en), ...l.phrases.flatMap(p => [p.en, p.swapEn, ...p.alts]), l.mission.sample, l.read?.text ?? '']
  for (const t of chinese) expect(t, '중국어 문장에 한글이 섞임').not.toMatch(/[가-힣]/)
  const korean = [l.title, l.scene, ...l.lines.map(x => x.ko), l.quiz.q, ...l.phrases.flatMap(p => [p.ko, p.note, p.swapKo]), l.mission.ko, ...l.mission.checks]
  for (const t of korean) expect(t).toMatch(/[가-힣\d]/)
  expect(JSON.stringify(l)).not.toMatch(/\uFFFD|달러|undefined/)
})
test('병음이 모든 한자에 하나씩 붙는다', () => {
  const zhLines = zh.pinyin.trim().split('\n')
  expect(zhLines).toHaveLength(china.pinyin.size)
  for (const [t, py] of china.pinyin) { expect(py.length, t).toBe(hanOf(t).length); for (const s of py) expect(s, t).toMatch(/^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüńňǹ]+$/) }
  for (const [w, py] of sounds.flatMap(s => s.list)) expect(py.split(' ')).toHaveLength(hanOf(w).length)
})
test('같은 표현을 두 번 가르치지 않는다', () => {
  const all = lessons.flatMap(l => l.phrases.map(p => p.en.toLowerCase().replace(/[.!?]$/, '')))
  expect(all.filter((p, i) => all.indexOf(p) !== i)).toEqual([])
  const zhAll = china.lessons.flatMap(l => l.phrases.map(p => bare(p.en).replace(/[，“”]/g, '')))
  expect(zhAll.filter((p, i) => zhAll.indexOf(p) !== i)).toEqual([])
})
test('본문과 화면의 모든 글자가 내장 글꼴에 있다', () => {
  const has = new Set(readFileSync('src/fonts/chars.txt', 'utf8'))
  const text = ['src/content', 'src/content/zh'].flatMap(d => readdirSync(d).filter(f => /\.(txt|ts)$/.test(f)).map(f => d + '/' + f)).concat(readdirSync('src').filter(f => /\.tsx?$/.test(f)).map(f => 'src/' + f)).map(f => readFileSync(f, 'utf8')).join('')
  expect([...new Set(text)].filter(c => /[가-힣\u00e0-\u01dc]/.test(c) && !has.has(c))).toEqual([])
})
test('모든 문장에 음원이 있고 쓰지 않는 음원이 없다', () => {
  const clips = [...lessons, ...china.lessons].flatMap((l: Lesson) => clipsOf(l)).concat(sounds.flatMap(s => s.list.map(([w]) => ['f', w] as ['f', string])))
  const need = new Set(clips.map(([v, t]) => clipName(v, t) + '.mp3'))
  expect([...need].filter(f => !existsSync('public/audio/' + f))).toEqual([])
  expect(readdirSync('public/audio').filter(f => !need.has(f))).toEqual([])
})
