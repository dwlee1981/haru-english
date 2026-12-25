// 수업 텍스트(영어 src/content/w*.txt, 중국어 zh/w*.txt, 일본어 ja/w*.txt)를 구조화한다. 앱, 음원 생성, 검수 테스트가 같은 파서를 쓴다.
// en, swapEn에는 배우는 언어의 문장이 들어간다. 중국어와 일본어 표현은 원본에서 단어마다 띄어 쓰고 words에 나눠 담는다.
export type Lang = 'en' | 'zh' | 'ja'
export type Voice = 'f' | 'm'
export type Line = { who: 'A' | 'B'; en: string; ko: string }
export type Quiz = { q: string; options: string[] } // options[0]이 정답이며 화면에서 섞는다
export type Phrase = {
  id: string; en: string; ko: string; note: string
  swapKo: string; swapEn: string; alts: string[]; words: string[]
}
export type Lesson = {
  id: string; week: number; day: number; title: string; scene: string
  lines: Line[]; quiz: Quiz; phrases: Phrase[]
  read?: { title: string; text: string; quiz: Quiz }
  mission: { ko: string; checks: string[]; sample: string }
}
export type Week = { week: number; title: string; unit: string; about: string; lessons: Lesson[] }

/** 수업 번호 앞 글자. 과정끼리 기록이 한 문서에서 섞이지 않게 한다. */
export const prefix: Record<Lang, string> = { en: 'w', zh: 'z', ja: 'j' }
/** 52주 과정(year)과 레벨 과정. 레벨 수업은 w101.txt~w106.txt에 두 단계씩 들어 있다. */
export type Track = 'year' | 'low' | 'mid' | 'high'
export const tracks: [Track, string][] = [['year', '52주'], ['low', '초급'], ['mid', '중급'], ['high', '고급']]
export const trackOf = (week: number): Track => week < 101 ? 'year' : tracks[1 + Math.floor((week - 101) / 2)][0]
export const weekName = (week: number) => week < 101 ? `${week}주` : `${tracks[1 + Math.floor((week - 101) / 2)][1]} ${(week - 101) % 2 + 1}단계`
/** 단어 조각에 보일 글자. 양 끝의 부호를 떼고, 짝이 맞는 낫표는 남긴다. */
export const tileOf = (w: string) => {
  const t = w.replace(/^[.,!?，。？！：“”、]+|[.,!?，。？！：“”、]+$/g, '')
  return t.includes('「') && t.includes('」') ? t : t.replace(/^[「」]+|[「」]+$/g, '')
}
/** 단어마다 띄어 쓴 중국어·일본어를 붙여 쓴다 */
export const joinWords = (s: string) => s.replace(/ (?=[^A-Za-z0-9])|(?<=[^A-Za-z0-9]) /g, '')
/** 병음을 붙일 한자 목록 */
export const hanOf = (s: string) => s.match(/[\u4e00-\u9fff〇]/g) ?? []

export function parseWeek(source: string, week: number, lang: Lang = 'en'): Week {
  const out: Week = { week, title: '', unit: '', about: '', lessons: [] }
  let lesson: Lesson | undefined
  source.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim()
    if (!line) return
    const tag = line[0], f = line.slice(2).split('|').map(s => s.trim())
    const need = (n: number) => {
      if (f.length < n || f.slice(0, n).some(s => !s)) throw Error(`w${week}.txt ${i + 1}행: 항목이 부족합니다 → ${line}`)
    }
    if (tag === 'W') { need(3); [out.title, out.unit, out.about] = f; return }
    if (tag === '#') {
      need(2)
      const day = out.lessons.length + 1
      lesson = { id: `${prefix[lang]}${week}d${day}`, week, day, title: f[0], scene: f[1], lines: [], quiz: { q: '', options: [] }, phrases: [], mission: { ko: '', checks: [], sample: '' } }
      out.lessons.push(lesson)
      return
    }
    if (!lesson) throw Error(`w${week}.txt ${i + 1}행: 수업 제목보다 먼저 나왔습니다`)
    if (tag === 'A' || tag === 'B') { need(2); lesson.lines.push({ who: tag, en: f[0], ko: f[1] }) }
    else if (tag === 'Q') { need(4); lesson.quiz = { q: f[0], options: f.slice(1) } }
    else if (tag === 'P') {
      need(5)
      lesson.phrases.push({
        id: `${lesson.id}p${lesson.phrases.length + 1}`, en: lang === 'en' ? f[0] : joinWords(f[0]), words: f[0].split(' '), ko: f[1], note: f[2], swapKo: f[3], swapEn: f[4],
        alts: (f[5] ?? '').split(';').map(s => s.trim()).filter(Boolean)
      })
    }
    else if (tag === 'R') { need(6); lesson.read = { title: f[0], text: f[1], quiz: { q: f[2], options: f.slice(3) } } }
    else if (tag === 'M') { need(3); lesson.mission = { ko: f[0], checks: f[1].split(';').map(s => s.trim()), sample: f[2] } }
    else throw Error(`w${week}.txt ${i + 1}행: 알 수 없는 표시 ${tag}`)
  })
  // 일본어는 말끝까지 갖춰 답하는 일이 많으므로 표현이 들어 있는 대화 문장 전체도 정답으로 본다
  if (lang === 'ja') for (const l of out.lessons) for (const p of l.phrases) {
    const core = p.en.replace(/[。？！]$/, '')
    const full = l.lines.flatMap(x => x.en.match(/[^。？！]+[。？！]*/g) ?? []).find(s => s.includes(core))?.replace(/[。！]$/, '')
    if (full && full !== core && !p.alts.includes(full)) p.alts.push(full)
  }
  return out
}

/** 폴더의 수업 파일 번호를 작은 것부터. 읽기 파일의 줄 순서가 이 순서를 따른다. */
export const weekFiles = (names: string[]) => names.flatMap(n => /^w(\d+)\.txt$/.exec(n)?.[1] ?? []).map(Number).sort((a, b) => a - b)

export const voiceOf = (who: 'A' | 'B'): Voice => who === 'A' ? 'f' : 'm'
const spoken = (sample: string) => sample.replace(/\s\/\s/g, ' ')

/** 수업 하나에 필요한 모든 음원 */
export function clipsOf(l: Lesson): [Voice, string][] {
  return [
    ...l.lines.map(x => [voiceOf(x.who), x.en] as [Voice, string]),
    ...l.phrases.flatMap(p => [['m', p.en], ['f', p.swapEn]] as [Voice, string][]),
    ['f', spoken(l.mission.sample)]
  ]
}
export const missionClip = (l: Lesson) => spoken(l.mission.sample)

/** 읽기가 필요한 중국어·일본어 문장. 이 순서대로 pinyin.txt와 yomi.txt에 한 줄씩 저장한다. */
export const textsOf = (lessons: Lesson[], more: string[] = []) => [...new Set([...lessons.flatMap(l => [
  ...l.lines.map(x => x.en), ...l.phrases.flatMap(p => [p.en, p.swapEn, ...p.alts]), ...(l.read ? [l.read.text] : []), l.mission.sample
]), ...more])]

/** 문장이 바뀌면 파일 이름도 바뀌어 예전 음원이 재생되지 않는다. (cyrb53) */
export function clipName(voice: Voice, text: string) {
  const s = voice + '|' + text
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}
