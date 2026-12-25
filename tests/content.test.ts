import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { clipName, clipsOf, hanOf, tracks, weekName, type Lesson } from '../src/course'
import en from '../src/content/en'
import ja from '../src/content/ja/index'
import { cells, sounds as jaSounds } from '../src/content/ja/sounds'
import zh from '../src/content/zh/index'
import { sounds } from '../src/content/zh/sounds'
import { cardsOf, extraClips, levels } from '../src/extra'
import { check, similarity } from '../src/grade'
import { missing as missingJa } from '../src/grade-ja'
import { missing, spell } from '../src/grade-zh'
import { bitsOf, kanji, romaji, sound } from '../src/kana'
import { build } from '../src/lessons'
import { stepsOf } from '../src/steps'

const english = build(en, 'en'), { lessons, plan, weeks } = english, china = build(zh, 'zh'), japan = build(ja, 'ja')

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
test('초급·중급·고급은 언어마다 두 단계 14개 수업이고 52주 과정과 섞이지 않는다', () => {
  for (const c of [build(en, 'en'), china, japan]) {
    expect(c.weeks.every(w => w.week <= 52)).toBe(true)
    for (const [t, name] of tracks.slice(1)) {
      const list = c.inTrack(t)
      expect(list.map(w => weekName(w.week))).toEqual([`${name} 1단계`, `${name} 2단계`])
      for (const w of list) { expect(w.unit).toBe(name); expect(w.lessons).toHaveLength(7); expect(w.title && w.about).toBeTruthy() }
    }
    expect(c.lessons).toHaveLength(364 + 42)
  }
})
test('병음이 모든 한자에 하나씩 붙는다', () => {
  const zhLines = zh.pinyin.trim().split('\n')
  expect(zhLines).toHaveLength(china.pinyin.size)
  for (const [t, py] of china.pinyin) { expect(py.length, t).toBe(hanOf(t).length); for (const s of py) expect(s, t).toMatch(/^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüńňǹ]+$/) }
  for (const [w, py] of sounds.flatMap(s => s.list)) expect(py.split(' ')).toHaveLength(hanOf(w).length)
})
test('일본어 과정도 52주이고 영어 과정과 단원 구성이 같다', () => {
  expect(japan.weeks).toHaveLength(52)
  japan.weeks.forEach((w, i) => { expect(w.week).toBe(i + 1); expect(w.unit).toBe(weeks[i].unit); expect(w.lessons).toHaveLength(7) })
  expect(japan.lessons.map(l => stepsOf(l, japan.lessons).map(s => s.kind).join())).toEqual(lessons.map(l => stepsOf(l, lessons).map(s => s.kind).join()))
})
const gradeJa = (answer: string, targets: string[]) => check(answer, targets, false, 'ja', japan.pinyin)
const read = (t: string) => bitsOf(japan.pinyin.get(t)![0])
test.each(japan.lessons)('$id $title', l => {
  expect(l.lines.length).toBeGreaterThanOrEqual(4)
  expect(new Set(l.quiz.options).size).toBe(3)
  expect(l.phrases.length).toBe(l.day === 7 ? 0 : 3)
  expect(l.mission.checks.length).toBeGreaterThanOrEqual(2)
  if (l.day === 4 || l.day === 7) { expect(l.read).toBeTruthy(); expect(new Set(l.read!.quiz.options).size).toBe(3) }
  for (const p of l.phrases) {
    expect(l.lines.some(x => x.en.includes(bare(p.en))), `대화에 없는 표현: ${p.en}`).toBe(true)
    expect(gradeJa(p.en, [p.swapEn]), `${p.en} = ${p.swapEn}`).not.toBe('right')
    expect(p.swapKo.includes(p.swapEn)).toBe(false)
    for (const a of [p.en, ...p.alts]) expect(gradeJa(a, [p.en, ...p.alts]), a).toBe('right')
    expect(p.words.join('').replace(/ /g, '')).toBe(p.en.replace(/ /g, ''))
    // 모두 가나로 쓰거나 로마자로 써도 맞아야 한다
    for (const t of [p.en, p.swapEn]) {
      expect(gradeJa(read(t).flat().map(b => b.y ?? b.t).join(''), [t]), t).toBe('right')
      if (!/[A-Za-z]/.test(t)) expect(gradeJa(read(t).map(w => romaji(sound(w))).join(' '), [t]), t).toBe('right')
      expect(missingJa('ない', t, japan.pinyin).map(x => x.text).join('')).toBe(t)
      expect(missingJa(t, t, japan.pinyin).some(x => x.miss)).toBe(false)
    }
    // 단어 조각의 경계가 읽기를 자르지 않아야 한다
    const edges = new Set<number>(); let at = 0
    for (const b of read(p.en).flat()) { if (b.y) for (let i = 1; i < b.t.length; i++) edges.add(at + i); at += b.t.length }
    let end = 0
    for (const w of p.words) { end = p.en.indexOf(w, end) + w.length; expect(edges.has(end), `${p.en} / ${w}`).toBe(false) }
  }
  const japanese = [...l.lines.map(x => x.en), ...l.phrases.flatMap(p => [p.en, p.swapEn, ...p.alts]), l.mission.sample, l.read?.text ?? '']
  for (const t of japanese) expect(t, '일본어 문장에 한글이 섞임').not.toMatch(/[가-힣]/)
  const korean = [l.title, l.scene, ...l.lines.map(x => x.ko), l.quiz.q, ...l.phrases.flatMap(p => [p.ko, p.note, p.swapKo]), l.mission.ko, ...l.mission.checks]
  for (const t of korean) expect(t).toMatch(/[가-힣\d]/)
  expect(JSON.stringify(l)).not.toMatch(/\uFFFD|달러|undefined/)
})
test('일본어 읽기가 원문과 맞고 모든 한자에 붙는다', () => {
  expect(ja.pinyin.trim().split('\n')).toHaveLength(japan.pinyin.size)
  for (const [t, [line]] of japan.pinyin) {
    const words = bitsOf(line)
    expect(words.flat().map(b => b.t).join('')).toBe(t)
    for (const b of words.flat()) { if (b.y) expect(b.y, t).toMatch(/^[ぁ-んー]+$/); else expect(kanji.test(b.t), t + ' / ' + b.t).toBe(false) }
    for (const w of words) expect(romaji(sound(w)), t).not.toMatch(/[ぁ-ヺ]/)
  }
  for (const c of cells) expect(romaji(c), c).toMatch(/^[a-z]+$/)
  for (const [t, r] of jaSounds.flatMap(s => s.list)) if (!kanji.test(t) && !r.includes(' ')) expect(romaji(t)).toBe(r)
})
test.each([['en', english], ['zh', china], ['ja', japan]] as const)('%s 문형·단어·소리 구별 자료', (lang, c) => {
  expect(c.notes).toHaveLength(30); expect(c.topics).toHaveLength(12); expect(c.pairSets).toHaveLength(8)
  for (const level of levels) { expect(c.notes.filter(n => n.level === level)).toHaveLength(10); expect(c.topics.filter(t => t.level === level)).toHaveLength(4) }
  const ok = (a: string, t: string[]) => check(a, t, false, lang, c.pinyin), foreign = (t: string) => expect(t, '배우는 말에 한글이 섞임').not.toMatch(/[가-힣]/)
  for (const n of c.notes) {
    expect(new Set(n.quiz.options).size, n.title).toBe(3)
    expect(n.trap && n.about && n.pattern).toBeTruthy()
    for (const e of n.examples) {
      foreign(e.en); expect(e.ko).toMatch(/[가-힣]/)
      for (const a of [e.en, ...e.alts]) expect(ok(a, [e.en, ...e.alts]), a).toBe('right')
      // 단어 조각을 이으면 원래 문장이 되고, 조각이 너무 많거나 적지 않다
      expect(e.words.join('').replace(/ /g, '')).toBe(e.en.replace(/ /g, '')); expect(e.words.length, e.en).toBeGreaterThanOrEqual(2); expect(e.words.length, e.en).toBeLessThanOrEqual(13)
    }
    expect(ok(n.card.en, [n.card.swapEn]), n.title).not.toBe('right')
  }
  for (const t of c.topics) {
    expect(t.words).toHaveLength(10); expect(new Set(t.words.map(w => w.ko)).size, t.title).toBe(10)
    for (const w of t.words) {
      foreign(w.en + w.swapEn); expect(w.swapKo).toMatch(/[가-힣]/)
      // 예문에 그 단어가 들어 있어야 한다(활용한 모양은 앞부분으로 확인)
      expect(w.swapEn.toLowerCase(), w.en).toContain(w.en.toLowerCase().slice(0, lang === 'en' ? Math.max(3, w.en.length - 2) : lang === 'ja' ? Math.max(1, w.en.length - 1) : lang === 'zh' && w.en !== '请假' ? w.en.length : 1))
    }
  }
  const words = c.topics.flatMap(t => t.words.map(w => w.en)); expect(words.filter((w, i) => words.indexOf(w) !== i)).toEqual([])
  for (const s of c.pairSets) {
    expect(s.pairs).toHaveLength(5)
    for (const [a, b] of s.pairs) { expect(a.text).not.toBe(b.text); if (lang === 'zh') { expect(a.reading).not.toBe(b.reading); for (const x of [a, b]) expect(x.reading.split(' ')).toHaveLength(hanOf(x.text).length) } if (lang === 'ja' && !kanji.test(a.text)) for (const x of [a, b]) expect(romaji(x.text)).toBe(x.reading) }
  }
  // 복습 카드는 번호로 찾을 수 있고 수업 표현과 번호가 겹치지 않는다
  const cards = cardsOf(c); expect(cards).toHaveLength(150); for (const p of cards) expect(c.phraseById.get(p.id)).toBe(p)
  expect(c.phraseById.size).toBe(c.lessons.flatMap(l => l.phrases).length + 150)
  for (const t of c.pinyin.size ? cards.flatMap(p => [p.en, p.swapEn]) : []) expect(c.pinyin.has(t), t).toBe(true)
})
test('Cloudflare 무료 요금제의 파일 수 한도(20,000개)에 여유가 있다', () => {
  expect(readdirSync('public/audio').length).toBeLessThan(19000)
})
test('같은 표현을 두 번 가르치지 않는다', () => {
  const all = lessons.flatMap(l => l.phrases.map(p => p.en.toLowerCase().replace(/[.!?]$/, '')))
  expect(all.filter((p, i) => all.indexOf(p) !== i)).toEqual([])
  const zhAll = china.lessons.flatMap(l => l.phrases.map(p => bare(p.en).replace(/[，“”]/g, '')))
  expect(zhAll.filter((p, i) => zhAll.indexOf(p) !== i)).toEqual([])
  const jaAll = japan.lessons.flatMap(l => l.phrases.map(p => bare(p.en).replace(/[、「」]/g, '')))
  expect(jaAll.filter((p, i) => jaAll.indexOf(p) !== i)).toEqual([])
})
test('본문과 화면의 모든 글자가 내장 글꼴에 있다', () => {
  const has = new Set(readFileSync('src/fonts/chars.txt', 'utf8'))
  const text = ['src/content', 'src/content/zh', 'src/content/ja'].flatMap(d => readdirSync(d).filter(f => /\.(txt|ts)$/.test(f)).map(f => d + '/' + f)).concat(readdirSync('src').filter(f => /\.tsx?$/.test(f)).map(f => 'src/' + f)).map(f => readFileSync(f, 'utf8')).join('')
  expect([...new Set(text)].filter(c => /[가-힣\u00e0-\u01dc]/.test(c) && !has.has(c))).toEqual([])
})
test('모든 문장에 음원이 있고 쓰지 않는 음원이 없다', () => {
  const clips = [...lessons, ...china.lessons, ...japan.lessons].flatMap((l: Lesson) => clipsOf(l)).concat([english, china, japan].flatMap(extraClips), [...sounds, ...jaSounds].flatMap(s => s.list.map(([w]) => ['f', w] as ['f', string])), cells.map(c => ['f', c] as ['f', string]))
  const need = new Set(clips.map(([v, t]) => clipName(v, t) + '.mp3'))
  expect([...need].filter(f => !existsSync('public/audio/' + f))).toEqual([])
  expect(readdirSync('public/audio').filter(f => !need.has(f))).toEqual([])
})
