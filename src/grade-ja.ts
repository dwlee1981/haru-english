// 일본어 답안 비교. 한자로 쓰든 가나로만 쓰든 같은 답으로 보고, 문장부호, 숫자 표기, 문장 끝의 よ·ね는 가리지 않는다.
// 일본어 입력기가 없어도 답할 수 있게 로마자도 받는다.
import { bitsOf, hira, kanji, romaji, sound, type Bit } from './kana'

type Spelling = Map<string, string[]>
export type Verdict = 'right' | 'close' | 'wrong'

// 같은 말을 한자로 적는 경우. 수업에서는 가나로 쓴다.
const common: [RegExp, string][] = ([
  ['下さ', 'くださ'], ['出来', 'でき'], ['良い', 'いい'], ['良', 'よ'], ['有難う', 'ありがとう'], ['有り難う', 'ありがとう'], ['御座い', 'ござい'], ['致し', 'いたし'], ['頂', 'いただ'], ['欲し', 'ほし'],
  ['沢山', 'たくさん'], ['丁度', 'ちょうど'], ['駄目', 'だめ'], ['美味し', 'おいし'], ['嬉し', 'うれし'], ['面白', 'おもしろ'], ['可愛', 'かわい'], ['綺麗', 'きれい'], ['宜し', 'よろし'], ['時々', 'ときどき'],
  ['無い', 'ない'], ['何処', 'どこ'], ['此処', 'ここ'], ['其処', 'そこ'], ['為', 'ため'], ['事', 'こと'], ['貴方', 'あなた'], ['子供', 'こども'], ['友だち', 'ともだち'], ['友達', 'ともだち'], ['皆さん', 'みなさん'], ['御願い', 'おねがい'],
  ['分か', 'わか'], ['判', 'わか'], ['解', 'わか'], ['先程', 'さきほど'], ['大体', 'だいたい'], ['多分', 'たぶん'], ['是非', 'ぜひ'], ['勿論', 'もちろん'], ['程', 'ほど'], ['迄', 'まで'], ['位', 'くらい'], ['頃', 'ごろ']
] as const).map(([a, b]) => [new RegExp(`(?<![\\u4e00-\\u9fff])${a}${kanji.test(a.at(-1)!) ? '(?![\\u4e00-\\u9fff])' : ''}`, 'g'), b]) // 仕事의 事처럼 다른 낱말에 든 글자는 건드리지 않는다

const unit: Record<string, number> = { 十: 10, 百: 100, 千: 1000 }
const numeral = /^[〇一二三四五六七八九十百千万]+$/
/** 한자 숫자를 아라비아 숫자로 */
function digits(s: string) {
  const d = (c: string) => '〇一二三四五六七八九'.indexOf(c)
  if (!/[十百千万]/.test(s)) return [...s].map(d).join('')
  let total = 0, part = 0, n = 0
  for (const c of s) {
    if (c === '万') { total += (part + n || 1) * 10000; part = n = 0 }
    else if (unit[c]) { part += (n || 1) * unit[c]; n = 0 }
    else n = n * 10 + d(c)
  }
  return String(total + part + n)
}
const optional = /^(はい|ええ|うん|ううん|いいえ|あの|えっと)、/
const tail = /(?<=です|ます|ません|せん|した|った|んだ|[るいたかうだ])(よね|よ|ね)(?=$|[。、！？!?])/g
/** 비교에 쓰지 않는 말과 문장부호를 뺀다 */
const strip = (s: string, whole = false) => {
  const t = s.normalize('NFKC').replace(/(\d),(\d{3})/g, '$1$2').replace(/(\d+):00/g, '$1時').replace(/(\d+):(\d+)/g, '$1時$2分').replace(/%/g, 'パーセント')
  const cut = whole ? t : t.trim().replace(optional, '').replace(tail, '')
  return hira(cut || t).toLowerCase().replace(/[^\p{L}\p{N}ー々]/gu, '')
}
const kanaOf = (words: Bit[][]) => words.flat().map(b => b.y ?? b.t).join('')
const plainOf = (words: Bit[][]) => words.flat().map(b => b.t).join('')

/** 읽기를 붙인 문장에서 맺음말과 부호를 뺀 뒤 한자·가나·숫자 어느 표기로 써도 맞는 규칙을 만든다 */
function pattern(line: string) {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const text = plainOf(bitsOf(line)), keep = new Array<boolean>(text.length).fill(true)
  const head = optional.exec(text)
  if (head && head[0].length < text.replace(/[。？！]$/, '').length) keep.fill(false, 0, head[0].length)
  for (const m of text.matchAll(tail)) keep.fill(false, m.index, m.index + m[0].length)
  let at = 0, out = ''
  const bits = bitsOf(line).flat()
  for (let i = 0; i < bits.length; i++) {
    const b = bits[i]
    if (b.y && numeral.test(b.t)) { // 이어진 숫자는 한꺼번에 본다
      let t = b.t, y = b.y, j = i + 1
      while (bits[j]?.y && numeral.test(bits[j].t)) { t += bits[j].t; y += bits[j].y; j++ }
      if (t === '三十' && bits[j]?.t === '分' && /時$/.test(bits[i - 1]?.t ?? '')) { out += '(?:(?:三十|30|さんじゅっ)(?:分|ぷん)|半|はん)'; at += 3; i = j; continue }
      out += `(?:${t}|${digits(t)}|${hira(y)})`; at += t.length; i = j - 1
    } else if (b.y && /^時?半$/.test(b.t)) {
      out += b.t === '半' ? '(?:半|はん|30分|三十分|さんじゅっぷん)' : '(?:時|じ)(?:半|はん|30分|三十分|さんじゅっぷん)'; at += b.t.length
    } else if (b.y) { out += `(?:${esc(hira(b.t))}|${hira(b.y)})`; at += b.t.length }
    else for (const c of b.t) { if (keep[at++]) out += esc(strip(c)) }
  }
  return new RegExp('^' + out + '$')
}

// 과정 전체에서 가장 많이 나온 한자의 읽기. 정답에 없는 말을 한자로 썼을 때 쓴다.
const books = new WeakMap<Spelling, Map<string, string>>()
function bookOf(spelling: Spelling) {
  let book = books.get(spelling)
  if (!book) {
    const count = new Map<string, Map<string, number>>()
    for (const [line] of spelling.values()) for (const b of bitsOf(line).flat()) if (b.y) {
      const m = count.get(b.t) ?? new Map<string, number>()
      m.set(b.y, (m.get(b.y) ?? 0) + 1); count.set(b.t, m)
    }
    book = new Map([...count].map(([t, m]) => [t, [...m].sort((a, b) => b[1] - a[1])[0][0]]))
    books.set(spelling, book)
  }
  return book
}
const toKanji = (n: string) => {
  let v = Number(n), out = ''
  if (n.length > 8 || (n.length > 1 && n[0] === '0')) return [...n].map(c => '〇一二三四五六七八九'[Number(c)]).join('')
  if (!v) return '〇'
  if (v >= 10000) { out = toKanji(String(Math.floor(v / 10000))) + '万'; v %= 10000 }
  for (const [c, u] of [['千', 1000], ['百', 100], ['十', 10]] as const) { const k = Math.floor(v / u); if (k) out += (k > 1 ? '一二三四五六七八九'[k - 1] : '') + c; v %= u }
  return out + (v ? '一二三四五六七八九'[v - 1] : '')
}
/** 답안을 가나로 바꾼다. 정답에 나온 읽기를 먼저 쓰고, 二百から三百처럼 읽기가 둘이면 나온 순서대로 쓴다. */
function toKana(s: string, target: Bit[][], spelling: Spelling) {
  const own = new Map<string, string[]>(), book = bookOf(spelling)
  for (const b of target.flat()) if (b.y) own.set(b.t, [...own.get(b.t) ?? [], b.y])
  let t = s.replace(/\d+/g, toKanji)
  const first = (k: string) => { const l = own.get(k)!; return l.length > 1 ? l.shift()! : l[0] }
  for (const [m, get] of [[own, first], [book, (k: string) => book.get(k)!]] as const) t = t.replace(/[\u4e00-\u9fff々〇]+/g, run => {
    let out = ''
    for (let i = 0; i < run.length;) {
      let n = run.length - i
      while (n && !m.has(run.slice(i, i + n))) n--
      out += n ? get(run.slice(i, i + n)) : run[i]; i += n || 1
    }
    return out
  })
  return hira(t)
}
function lcs(a: string, b: string) {
  const t = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1])
  return t
}
const ratio = (a: string, b: string) => a && b ? 2 * lcs(a, b)[0][0] / (a.length + b.length) : 0

/** 표기 방식과 긴소리 차이를 지운 로마자 */
const loose = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '')
  .replace(/sy(?=[auo])/g, 'sh').replace(/(ty|cy)(?=[auo])/g, 'ch').replace(/(zy|jy)(?=[auo])/g, 'j').replace(/(?<!s)si/g, 'shi').replace(/ti/g, 'chi').replace(/tu/g, 'tsu').replace(/(?<![sc])hu/g, 'fu').replace(/[zd]i/g, 'ji').replace(/du/g, 'zu')
  .replace(/wo/g, 'o').replace(/cch/g, 'tch').replace(/m(?=[bp])/g, 'n').replace(/nn/g, 'n').replace(/o[ou]+/g, 'o').replace(/uu+/g, 'u').replace(/aa+/g, 'a').replace(/ii+/g, 'i').replace(/ee+/g, 'e')
export const isRomaji = (s: string) => /[a-zA-Z]/.test(s) && !/[ぁ-ヺ]/.test(s) && !kanji.test(s)

export const words = (text: string) => isRomaji(text) ? [text] : [...strip(text)]
export function check(answer: string, targets: string[], spoken: boolean, spelling: Spelling): Verdict {
  const lines = targets.map(t => spelling.get(t)?.[0] ?? t)
  if (isRomaji(answer)) {
    const mine = loose(answer)
    const best = Math.max(...lines.flatMap(l => {
      const w = bitsOf(l), plain = (x: Bit[][]) => loose(x.map(b => romaji(sound(b))).join(' '))
      return [ratio(mine, plain(w)), ratio(mine, plain(w.map(x => x.map(b => ({ t: b.t, y: b.y })))))]
    }))
    return best === 1 ? 'right' : best >= 0.85 ? 'close' : 'wrong'
  }
  let given = strip(answer)
  if (lines.some(l => pattern(l).test(given))) return 'right'
  for (const [a, b] of common) given = given.replace(a, b)
  if (lines.some(l => pattern(l).test(given))) return 'right'
  const best = Math.max(...lines.map(l => { const w = bitsOf(l); return ratio(toKana(given, w, spelling), strip(kanaOf(w))) }))
  if (best === 1 || (spoken && best >= 0.92)) return 'right'
  return best >= (spoken ? 0.6 : 0.72) ? 'close' : 'wrong'
}

/** 답안에 빠졌거나 다르게 쓴 단어를 표시한다 */
export function missing(answer: string, target: string, spelling: Spelling): { text: string; miss: boolean }[] {
  if (isRomaji(answer)) return [{ text: target, miss: false }]
  const w = bitsOf(spelling.get(target)?.[0] ?? target)
  let given = strip(answer, true)
  for (const [a, b] of common) given = given.replace(a, b)
  const mine = toKana(given, w, spelling), parts = w.map(x => ({ text: x.map(b => b.t).join(''), key: hira(x.map(b => b.y ?? b.t).join('')).toLowerCase().replace(/[^\p{L}\p{N}ー]/gu, '') }))
  const goal = parts.map(p => p.key).join(''), t = lcs(mine, goal), hit = new Set<number>()
  for (let i = 0, j = 0; i < mine.length && j < goal.length;) {
    if (mine[i] === goal[j] && t[i][j] === t[i + 1][j + 1] + 1) { hit.add(j); i++; j++ }
    else if (t[i + 1][j] >= t[i][j + 1]) i++
    else j++
  }
  const out: { text: string; miss: boolean }[] = []
  let at = 0
  for (const { text, key } of parts) {
    const miss = !/^(よ|ね|よね|はい|ええ|うん|いいえ)$/.test(key) && [...key].some((_, k) => !hit.has(at + k))
    at += key.length
    const last = out.at(-1)
    if (last && last.miss === miss) last.text += text; else out.push({ text, miss })
  }
  return out
}
