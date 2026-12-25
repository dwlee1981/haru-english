import { describe, expect, test, vi } from 'vitest'
import { addDays, bump, dayTotal, dueCards, emptyDoc, learn, merge, review, stable, tallyKey, toDoc, today, type Doc } from '../src/doc'
import { check, missing } from '../src/grade'
import { missing as missingJa } from '../src/grade-ja'
import { missing as missingZh } from '../src/grade-zh'
import { romaji } from '../src/kana'
import en from '../src/content/en'
import ja from '../src/content/ja/index'
import type { Track } from '../src/course'
import zh from '../src/content/zh/index'
import { build, lessons } from '../src/lessons'
import { nextLesson, reviewDaily } from '../src/steps'

const T = Date.parse('2026-12-24T03:00:00Z') // 한국 시간 24일 정오
describe('채점', () => {
  test.each([
    ["I'd like the soup", "I would like the soup."], ['can i get a latte', 'Can I get a latte?'], ['To go', 'To go, please.'],
    ['Did you say 6:15?', 'Did you say six fifteen?'], ['I’ll call you in 10 minutes', "I'll call you in ten minutes."], ["I can't do weekends", 'I cannot do weekends.']
  ])('%s = %s', (a, b) => expect(check(a, [b])).toBe('right'))
  test('다른 뜻은 정답이 아니다', () => {
    expect(check('Do you have a smaller size?', ['Do you have a larger size?'])).toBe('close')
    expect(check('Hello', ['Can I get a latte?'])).toBe('wrong'); expect(check('  ', ['Yes'])).toBe('wrong')
  })
  test('빠진 단어 표시', () => expect(missing('Can I get latte', 'Can I get a latte?').filter(x => x.miss).map(x => x.text)).toEqual(['a']))
})
describe('일본어 채점', () => {
  const py = new Map([['駅はどこですか？', ['駅[えき]|は{わ}|どこ|です|か？']], ['四百五十円です。', ['四[よん]百[ひゃく]五[ご]十[じゅう]円[えん]|です。']], ['お水をください', ['お水[みず]|を|ください']], ['九時半に会いましょう。', ['九[く]時半[じはん]|に|会[あ]いましょう。']], ['大きいのはありますか？', ['大[おお]きい|の|は{わ}|あります|か？']], ['はい、いいですね。', ['はい、|いい|です|ね。']]])
  const grade = (a: string, b: string, spoken = false) => check(a, [b], spoken, 'ja', py)
  test('한자, 가나, 가타카나, 숫자 표기를 가리지 않는다', () => {
    for (const a of ['駅はどこですか', 'えきはどこですか？', '駅は、どこですか。', '駅はドコですか']) expect(grade(a, '駅はどこですか？'), a).toBe('right')
    for (const a of ['450円です', '四百五十円です', 'よんひゃくごじゅうえんです']) expect(grade(a, '四百五十円です。'), a).toBe('right')
    for (const a of ['お水を下さい', 'おみずをください']) expect(grade(a, 'お水をください'), a).toBe('right')
    for (const a of ['9時半に会いましょう', '9:30に会いましょう', '九時30分に会いましょう']) expect(grade(a, '九時半に会いましょう。'), a).toBe('right')
    expect(grade('いいです', 'はい、いいですね。')).toBe('right')
  })
  test('로마자로 답할 수 있다', () => {
    for (const a of ['eki wa doko desu ka', 'Eki ha doko desuka?', 'ekiwadokodesuka']) expect(grade(a, '駅はどこですか？'), a).toBe('right')
    for (const a of ['ōkii no wa arimasu ka', 'ookii no wa arimasu ka', 'okii no ha arimasuka']) expect(grade(a, '大きいのはありますか？'), a).toBe('right')
    expect(grade('omizu wo kudasai', 'お水をください')).toBe('right')
    expect(grade('mizu', '駅はどこですか？')).toBe('wrong')
  })
  test('다른 말은 틀렸거나 비슷하다고 알려 준다', () => {
    expect(grade('銀行はどこですか', '駅はどこですか？')).not.toBe('right')
    expect(grade('駅がどこですか', '駅はどこですか？')).toBe('close')
    expect(grade('ありがとう', '駅はどこですか？')).toBe('wrong')
    expect(missingJa('大きいのがありますか', '大きいのはありますか？', py).filter(x => x.miss).map(x => x.text)).toEqual(['は'])
  })
  test('로마자 표기', () => {
    for (const [k, r] of [['がっこう', 'gakkō'], ['おも/う', 'omou'], ['い/って', 'itte'], ['ビール', 'bīru'], ['しんゆう', "shin'yū"], ['こんにち/わ', 'konnichiwa'], ['チェック', 'chekku'], ['パーティー', 'pātī'], ['まっちゃ', 'matcha'], ['きょう', 'kyō'], ['ファイル', 'fairu']]) expect(romaji(k)).toBe(r)
  })
})
describe('중국어 채점', () => {
  const py = new Map([['我要一杯拿铁', 'wǒ yào yì bēi ná tiě'.split(' ')], ['我去旅行。', 'wǒ qù lǚ xíng'.split(' ')]])
  const grade = (a: string, b: string, spoken = false) => check(a, [b], spoken, 'zh', py)
  test.each([
    ['我要一杯拿铁。', '我要一杯拿铁'], ['请给我菜单', '给我菜单。'], ['你要点什么', '您要点什么？'], ['车站在哪里？', '车站在哪儿？'], ['三点30分', '三点三十分'], ['一共45元', '一共四十五块。'],
    ['11点见', '十一点见。'], ['两个人', '2个人'], ['三百五十块', '三百五块'], ['wo yao yi bei na tie', '我要一杯拿铁'], ['Wǒ yào yìbēi nátiě', '我要一杯拿铁'], ['wo qu lvxing', '我去旅行。'], ['减少了8%', '减少了百分之八']
  ])('%s = %s', (a, b) => expect(grade(a, b)).toBe('right'))
  test('다른 뜻은 정답이 아니다', () => {
    expect(grade('我要一杯美式', '我要一杯拿铁')).toBe('close'); expect(grade('你好', '我要一杯拿铁')).toBe('wrong')
    expect(grade('wo yao yi bei cha', '我要一杯拿铁')).not.toBe('right'); expect(grade('。', '我要一杯拿铁')).toBe('wrong'); expect(grade('十二点', '十点')).not.toBe('right')
  })
  test('빠진 글자 표시', () => expect(missingZh('我要一杯茶', '我要一杯拿铁。')).toEqual([{ text: '我要一杯', miss: false }, { text: '拿铁', miss: true }, { text: '。', miss: false }]))
})
test('두 과정의 학습 시간과 시작 위치는 따로 센다', () => {
  let d = bump(emptyDoc(), tallyKey('pc', 'en'), t => { t.s = 60 }, '2026-12-24')
  d = bump(d, tallyKey('pc', 'zh'), t => { t.s = 90 }, '2026-12-24')
  d = bump(d, tallyKey('pc', 'ja'), t => { t.s = 30 }, '2026-12-24')
  expect([dayTotal(d, '2026-12-24').s, dayTotal(d, '2026-12-24', 'zh').s, dayTotal(d, '2026-12-24', 'ja').s]).toEqual([60, 90, 30])
  const china = build(zh, 'zh').lessons
  const japan = build(ja, 'ja').lessons
  d.settings.start = 'w3d1'; d.settings.startZh = 'z5d1'; d.settings.startJa = 'j4d1'; d = toDoc(JSON.parse(JSON.stringify(d)))!
  expect([nextLesson(d, lessons)!.id, nextLesson(d, china)!.id, nextLesson(d, japan)!.id]).toEqual(['w3d1', 'z5d1', 'j4d1'])
})
test('레벨 과정은 52주 과정과 진도를 따로 센다', () => {
  const c = build(en, 'en'), of = (t: Track) => c.inTrack(t).flatMap(w => w.lessons), year = of('year')
  const d = emptyDoc()
  d.settings.start = 'w3d1'; d.lessons.w3d1 = { step: 2, at: 9 }; d.lessons.w101d1 = { step: 0, done: '2026-12-24', at: 5 }
  expect([nextLesson(d, year)!.id, nextLesson(d, of('low'))!.id, nextLesson(d, of('mid'))!.id, nextLesson(d, of('high'))!.id]).toEqual(['w3d1', 'w101d2', 'w103d1', 'w105d1'])
  for (const l of of('low')) d.lessons[l.id] = { step: 0, done: '2026-12-24', at: 5 }
  expect(nextLesson(d, of('low'))).toBeUndefined(); expect(nextLesson(d, year)!.id).toBe('w3d1')
})
test('고른 과정은 저장되고 모르는 값은 버린다', () => {
  const d = emptyDoc(); d.settings.tracks = { zh: 'mid' }
  expect(toDoc(JSON.parse(JSON.stringify(d)))).toEqual(d)
  expect(toDoc({ v: 2, settings: { tracks: { en: 'expert', ko: 'low', ja: 'high' } } })!.settings.tracks).toEqual({ ja: 'high' })
  expect(toDoc({ v: 2, settings: { tracks: { en: 'year' } } })!.settings).not.toHaveProperty('tracks')
})
describe('복습 일정', () => {
  test('첫 학습은 내일, 이후 3·8·20·50·120·240·240일', () => {
    let c = learn(undefined, 'ok', T), now = T
    expect(c.due).toBe('2026-12-25')
    const gaps = []
    for (let i = 0; i < 7; i++) { now = Date.parse(c.due + 'T03:00:00Z'); const n = review(c, 'ok', now); gaps.push((Date.parse(n.due) - Date.parse(c.due)) / 864e5); c = n }
    expect(gaps).toEqual([3, 8, 20, 50, 120, 240, 240])
  })
  test('힌트는 한 단계, 오답은 절반으로, 미리 연습은 그대로', () => {
    const c = { due: '2026-12-20', streak: 3, miss: false, at: 1 }
    expect(review(c, 'hint', T)).toMatchObject({ streak: 2, due: '2026-12-25', miss: false })
    expect(review(c, 'miss', T)).toMatchObject({ streak: 1, due: '2026-12-25', miss: true })
    expect(review({ ...c, streak: 6 }, 'miss', T).streak).toBe(3)
    const early = { ...c, due: '2026-12-30' }
    expect(review(early, 'ok', T)).toBe(early)
  })
  test('오답 우선, 그다음 오래된 순', () => {
    const d = emptyDoc(); const c = (due: string, miss = false) => ({ due, miss, streak: 0, at: 1 })
    d.cards = { a: c('2026-12-23'), b: c('2026-12-20'), c: c('2026-12-24', true), d: c('2026-12-25') }
    expect(dueCards(d, '2026-12-24')).toEqual(['c', 'b', 'a'])
  })
  test('한국 자정에 날짜가 바뀐다', () => { expect(today(Date.parse('2026-12-24T14:59:59Z'))).toBe('2026-12-24'); expect(today(Date.parse('2026-12-24T15:00:00Z'))).toBe('2026-12-25'); expect(addDays('2026-12-31', 1)).toBe('2027-01-01') })
})
describe('기기 간 병합', () => {
  const make = (dev: string, sec: number, over: Partial<Doc> = {}) => ({ ...bump(emptyDoc(), dev, t => { t.s = sec; t.L = [1, 2] }, '2026-12-24'), ...over })
  const a = make('phone', 480, { lessons: { w1d1: { step: 0, done: '2026-12-23', at: 5 }, w1d2: { step: 3, at: 9 } }, cards: { x: { due: '2026-12-25', streak: 0, miss: true, at: 7 } } })
  const b = make('pc', 600, { lessons: { w1d1: { step: 4, at: 8 }, w1d3: { step: 1, at: 2 } }, cards: { x: { due: '2026-12-27', streak: 1, miss: false, at: 8 } } })
  test('시간은 합산되고 완료와 최신 복습이 남는다', () => {
    const m = merge(a, b)
    expect(dayTotal(m, '2026-12-24')).toMatchObject({ s: 1080, L: [2, 4] })
    expect(m.lessons.w1d1.done).toBe('2026-12-23'); expect(Object.keys(m.lessons)).toHaveLength(3); expect(m.cards.x.streak).toBe(1)
  })
  test('순서·반복과 무관하게 같은 결과', () => {
    const c = make('tab', 60, { cards: { x: { due: '2026-12-26', streak: 0, miss: false, at: 8 } } })
    const s = stable(merge(merge(a, b), c))
    expect(stable(merge(a, merge(c, b)))).toBe(s); expect(stable(merge(merge(c, a), merge(b, a)))).toBe(s)
  })
  test('초기화한 뒤 다른 기기의 옛 기록이 되살아나지 않는다', () => expect(merge(a, emptyDoc(100))).toEqual(emptyDoc(100)))
})
describe('외부 데이터', () => {
  const ids = { lessons: lessons.map(l => l.id), phrase: (en: string) => lessons.flatMap(l => l.phrases).find(p => p.en === en)?.id }
  test('이전 버전 기록을 옮긴다', () => {
    const d = toDoc({ day: 2, stage: 1, date: '2026-12-24', seconds: 300, minutes: 10, elapsed: 3, cards: { 'To go, please.': { due: '2026-12-25', streak: 1, missed: false }, 없는문장: { due: '2026-12-25', streak: 1, missed: false } } }, ids)!
    expect(Object.keys(d.lessons)).toEqual(['w1d1', 'w1d2']); expect(d.cards).toEqual({ w1d1p2: { due: '2026-12-25', streak: 1, miss: false, at: 1 } }); expect(dayTotal(d, '2026-12-24').s).toBe(300)
  })
  test('망가진 값은 버린다', () => {
    expect(toDoc(null)).toBeNull(); expect(toDoc({ v: 1 }, ids)).toBeNull()
    const d = toDoc({ v: 2, epoch: 'x', settings: { goal: 99 }, cards: { a: { due: 'bad' } }, lessons: [], days: { nope: {}, '2026-01-01': { d: { s: -5, L: [9, 2] } } } })!
    expect(d.settings.goal).toBe(20); expect(d.cards).toEqual({}); expect(d.days['2026-01-01'].d).toMatchObject({ s: 0, L: [2, 2] })
  })
  test('정상 문서는 왕복해도 같다', () => { const d = bump(emptyDoc(3), 'x', t => { t.s = 9; t.W = [1, 1] }); expect(toDoc(JSON.parse(JSON.stringify(d)))).toEqual(d) })
})
test('다음 수업: 하던 수업 → 시작 위치 이후', () => {
  const d = emptyDoc()
  expect(nextLesson(d, lessons)!.id).toBe('w1d1')
  d.settings.start = 'w3d1'; expect(nextLesson(d, lessons)!.id).toBe('w3d1')
  d.lessons.w2d2 = { step: 2, at: 1 }; expect(nextLesson(d, lessons)!.id).toBe('w2d2')
  for (const l of lessons) d.lessons[l.id] = { step: 0, done: '2026-01-01', at: 1 }
  expect(nextLesson(d, lessons)).toBeUndefined()
})

test('매일 새 표현 3개를 배우고 85%를 떠올리면 1년 동안 복습이 거의 밀리지 않는다', () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  let doc = emptyDoc(), late = 0, done = 0
  for (let day = 0; day < 364; day++) {
    const now = T + day * 864e5, date = today(now)
    for (const id of dueCards(doc, date).slice(0, reviewDaily(20))) {
      late += (Date.parse(date) - Date.parse(doc.cards[id].due)) / 864e5; done++
      const r = random()
      doc = { ...doc, cards: { ...doc.cards, [id]: review(doc.cards[id], r < .85 ? 'ok' : r < .9 ? 'hint' : 'miss', now) } }
    }
    if (day % 7 < 6) for (let i = 0; i < 3; i++) doc = { ...doc, cards: { ...doc.cards, [`c${day}p${i}`]: learn(undefined, 'ok', now) } }
  }
  expect(dueCards(doc, today(T + 364 * 864e5)).length).toBeLessThan(60)
  expect(late / done).toBeLessThan(1)
})
describe('오늘 권할 연습', async () => {
  vi.stubGlobal('window', {})
  const p = await import('../src/practice')
  const done = (ids: string[], at = T): Doc['lessons'] => Object.fromEntries(ids.map(id => [id, { step: 0, done: '2026-12-24', at }]))
  test('처음에는 초급 문형부터, 과정을 바꾸면 그 난도부터 권한다', () => {
    const d = emptyDoc()
    expect(p.nextNote(d)!.id).toBe('wg1'); expect(p.nextTopic(d)!.id).toBe('wv1'); expect(p.levelNow(d)).toBe('초급')
    expect(p.nextNote({ ...d, settings: { ...d.settings, tracks: { en: 'high' } } })!.level).toBe('고급')
    expect(p.levelNow({ ...d, settings: { ...d.settings, start: 'w20d1' } })).toBe('중급')
  })
  test('위 난도를 다 하면 아래 난도로 돌아오고, 모두 하면 더 권하지 않는다', () => {
    const d = { ...emptyDoc(), settings: { ...emptyDoc().settings, tracks: { en: 'high' as Track } } }
    expect(p.nextNote({ ...d, lessons: done(Array.from({ length: 10 }, (_, i) => 'wg' + (i + 21))) })!.id).toBe('wg1')
    expect(p.nextNote({ ...d, lessons: done(Array.from({ length: 30 }, (_, i) => 'wg' + (i + 1))) })).toBeUndefined()
  })
  test('할 수 없는 연습은 권하지 않고, 날마다 종류가 바뀐다', () => {
    const paths = (d: Doc) => new Set(Array.from({ length: 7 }, (_, i) => p.suggest(d, addDays('2026-12-24', i))!.path.split('/')[1]))
    expect([...paths(emptyDoc())].sort()).toEqual(['note', 'pair', 'word'])
    const learned = { ...emptyDoc(), lessons: done(['w1d1']), cards: Object.fromEntries([1, 2, 3].map(i => ['w1d1p' + i, learn(undefined, 'ok', T)])) }
    expect([...paths(learned)].sort()).toEqual(['dictation', 'note', 'pair', 'shadow', 'word'])
  })
  test('약한 표현은 틀린 것부터 나온다', () => {
    const card = (streak: number, miss: boolean) => ({ due: '2026-12-30', streak, miss, at: 1 })
    expect(p.weakCards({ ...emptyDoc(), cards: { w1d1p1: card(0, false), w1d1p2: card(2, true), w1d1p3: card(4, false), 없는표현: card(0, true) } })).toEqual(['w1d1p2', 'w1d1p1'])
  })
  test('연습 기록도 수업처럼 기기 사이에서 합쳐진다', () => {
    const a = { ...emptyDoc(), lessons: done(['wg1']) }, b = { ...emptyDoc(), lessons: done(['wv1'], T + 5) }
    const m = toDoc(JSON.parse(JSON.stringify(merge(a, b))))!
    expect(p.isDone(m, 'wg1') && p.isDone(m, 'wv1')).toBe(true); expect(stable(merge(b, a))).toBe(stable(merge(a, b)))
  })
})
