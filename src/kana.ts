// 일본어 읽기. yomi.txt의 한 줄은 '駅[えき]|は{わ}|どこ|です|か？'처럼 단어를 |로 나누고, 한자 뒤에 [읽기], 조사 뒤에 {소리}를 적는다.
/** t는 화면에 보이는 글자, y는 한자의 읽기, s는 조사 は·へ의 소리 */
export type Bit = { t: string; y?: string; s?: string }
export const kanji = /[\u4e00-\u9fff々〇]/
export const bitsOf = (line: string): Bit[][] => line.split('|').map(w => {
  const out: Bit[] = []
  for (const m of w.matchAll(/([\u4e00-\u9fff々〇ヶ]+)\[([^\]]*)\]|([はへ])\{(.)\}|((?:(?![\u4e00-\u9fff々〇]|[はへ]\{)[^])+)|[^]/g))
    out.push(m[1] ? { t: m[1], y: m[2] } : m[3] ? { t: m[3], s: m[4] } : { t: m[0] })
  return out
}).filter(w => w.length)

/** 가타카나를 히라가나로 */
export const hira = (s: string) => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))

const rows: Record<string, string> = {
  あ: 'a i u e o', か: 'ka ki ku ke ko', さ: 'sa shi su se so', た: 'ta chi tsu te to', な: 'na ni nu ne no', は: 'ha hi fu he ho', ま: 'ma mi mu me mo', ら: 'ra ri ru re ro',
  が: 'ga gi gu ge go', ざ: 'za ji zu ze zo', だ: 'da ji zu de do', ば: 'ba bi bu be bo', ぱ: 'pa pi pu pe po'
}
const line: Record<string, string> = {
  あ: 'あいうえお', か: 'かきくけこ', さ: 'さしすせそ', た: 'たちつてと', な: 'なにぬねの', は: 'はひふへほ', ま: 'まみむめも', ら: 'らりるれろ',
  が: 'がぎぐげご', ざ: 'ざじずぜぞ', だ: 'だぢづでど', ば: 'ばびぶべぼ', ぱ: 'ぱぴぷぺぽ'
}
const table: Record<string, string> = { や: 'ya', ゆ: 'yu', よ: 'yo', わ: 'wa', を: 'o', ん: 'n', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゔ: 'vu' }
for (const k in rows) rows[k].split(' ').forEach((r, i) => { table[line[k][i]] = r })
const small: Record<string, string> = { ゃ: 'a', ゅ: 'u', ょ: 'o' }
const foreign: Record<string, string> = { てぃ: 'ti', でぃ: 'di', でゅ: 'dyu', とぅ: 'tu', どぅ: 'du', ちぇ: 'che', しぇ: 'she', じぇ: 'je', うぃ: 'wi', うぇ: 'we', うぉ: 'wo', つぁ: 'tsa', いぇ: 'ye' }
const long: Record<string, string> = { a: 'ā', i: 'ī', u: 'ū', e: 'ē', o: 'ō' }

/** 헵번식 로마자. 읽기와 뒤따르는 가나 사이의 /는 긴소리로 잇지 않는 자리다(思/う → omou). */
export function romaji(kana: string): string {
  const s = hira(kana)
  let out = '', double = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i], two = s.slice(i, i + 2)
    if (c === '/') continue
    if (c === 'っ') { double = true; continue }
    const end = out.at(-1) ?? ''
    if (c === 'ー') { if (long[end]) out = out.slice(0, -1) + long[end]; continue }
    if (s[i - 1] !== '/' && ((c === 'う' && (end === 'o' || end === 'u')) || (c === 'お' && end === 'o') || (c === 'あ' && end === 'a')) && !'ぁぃぅぇぉ'.includes(s[i + 1] || '-')) { out = out.slice(0, -1) + long[end]; continue }
    let r = foreign[two]
    if (r) i++
    else if (small[s[i + 1]] && table[c]?.endsWith('i')) { const head = table[c].slice(0, -1); r = head + (/(sh|ch|j)$/.test(head) ? '' : 'y') + small[s[i + 1]]; i++ }
    else if ('ぁぃぇぉ'.includes(s[i + 1] || '-') && 'ふゔ'.includes(c)) { r = (c === 'ふ' ? 'f' : 'v') + table[s[i + 1]]; i++ }
    else r = table[c] ?? c
    if (double) { r = (r.startsWith('ch') ? 't' : /^[a-z]/.test(r) ? r[0] : '') + r; double = false }
    if (/n$/.test(out) && s.slice(0, i).replace(/\/$/, '').endsWith('ん') && /^[aiueoy]/.test(r)) r = "'" + r
    out += r
  }
  return out
}
/** 단어 하나의 소리. 한자의 읽기와 뒤의 가나를 /로 나누어 romaji에 넘긴다. */
export const sound = (word: Bit[]) => word.map(b => (b.y ? b.y : b.s ?? b.t)).join('/')
