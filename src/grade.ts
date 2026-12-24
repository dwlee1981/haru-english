import { lang } from './lang'
import * as ja from './grade-ja'
import * as zh from './grade-zh'
import { pinyin } from './lessons'

// 답안 비교. 축약형, 문장부호, 숫자 표기, please 유무는 같은 답으로 본다.
const numbers: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12',
  thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18', nineteen: '19', twenty: '20', thirty: '30', forty: '40', fifty: '50'
}
const optional = new Set(['please', 'sorry', 'oh', 'um', 'uh', 'yes', 'okay', 'ok', 'well'])

export function words(text: string, course = lang): string[] {
  if (course === 'ja') return ja.words(text)
  if (course === 'zh') return zh.isPinyin(text) ? [text] : zh.words(text)
  const all = text.toLowerCase().normalize('NFKC').replace(/[’‘`´]/g, "'")
    .replace(/\bcan't\b|\bcannot\b/g, 'can not').replace(/\bwon't\b/g, 'will not').replace(/n't\b/g, ' not')
    .replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'ll\b/g, ' will').replace(/'ve\b/g, ' have').replace(/'d\b/g, ' would')
    .replace(/\blet's\b/g, 'let us').replace(/'s\b/g, ' is').replace(/(\d+):00\b/g, '$1')
    .replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(w => numbers[w] ?? w)
  const core = all.filter(w => !optional.has(w))
  return core.length ? core : all
}

export function lcs(a: string[], b: string[]) {
  const t = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1])
  return t[0][0]
}
export function similarity(a: string, b: string, course = lang) {
  const x = words(a, course), y = words(b, course)
  return x.length && y.length ? 2 * lcs(x, y) / (x.length + y.length) : 0
}

export type Verdict = 'right' | 'close' | 'wrong'
/** 말하기는 음성 인식 오차를 고려해 기준을 낮춘다. close는 학습자가 직접 판단한다. */
export function check(answer: string, targets: string[], spoken = false, course = lang, spelling = pinyin): Verdict {
  if (!words(answer, course).length) return 'wrong'
  if (course === 'ja') return ja.check(answer, targets, spoken, spelling)
  const typed = course === 'zh' && zh.isPinyin(answer) ? zh.plain(answer) : ''
  const best = Math.max(...targets.map(t => {
    if (!typed) return similarity(answer, t, course)
    const full = zh.spell(t, spelling.get(t))
    return full ? 2 * lcs([...typed], [...full]) / (typed.length + full.length) : 0
  }))
  if (typed) return best === 1 ? 'right' : best >= 0.8 ? 'close' : 'wrong'
  if (best === 1 || (spoken && best >= 0.85)) return 'right'
  return best >= (spoken ? 0.5 : 0.6) ? 'close' : 'wrong'
}

/** 정답 문장에서 답안에 빠졌거나 다르게 쓴 단어를 표시한다. */
export function missing(answer: string, target: string): { text: string; miss: boolean }[] {
  if (lang === 'zh') return zh.missing(answer, target)
  if (lang === 'ja') return ja.missing(answer, target, pinyin)
  const have = words(answer)
  let from = 0
  return target.split(' ').map(text => {
    const parts = words(text)
    let at = from
    for (const p of parts) {
      const found = have.indexOf(p, at)
      if (found < 0) return { text, miss: !optional.has(parts[0]) }
      at = found + 1
    }
    from = at
    return { text, miss: false }
  })
}
