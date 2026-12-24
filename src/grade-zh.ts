// 중국어 답안 비교. 문장부호, 您·你, 他·她, 这里·这儿, 숫자 표기, 문장 앞의 请은 같은 답으로 본다.
// 한자 입력기가 없어도 답할 수 있게 병음(성조는 없어도 됨)도 받는다.
import { hanOf } from './course'

const numeral = '零〇一二两三四五六七八九十百千万'
const unit: Record<string, number> = { 十: 10, 百: 100, 千: 1000, 万: 10000 }
const digitOf = (c: string) => c === '两' ? 2 : c === '〇' ? 0 : '零一二三四五六七八九'.indexOf(c)
function toNumber(s: string) {
  if (![...s].some(c => c in unit)) return [...s].map(digitOf).join('')
  let total = 0, part = 0, d = 0, last = 1
  for (const c of s) {
    if (c === '万') { total += (part + d || 1) * 10000; part = d = 0; last = 10000 }
    else if (c in unit) { part += (d || 1) * unit[c]; d = 0; last = unit[c] }
    else { d = digitOf(c); if (!d) last = 1 }
  }
  return String(total + part + d * (last >= 100 ? last / 10 : 1)) // 三百五 = 350
}
const same: Record<string, string> = { 您: '你', 她: '他', 它: '他', 元: '块' }
const optional = new Set([...'请啊呀哦嗯哎'])

type Token = { raw: string; key: string }
/** 비교 단위로 자른다. key가 비어 있으면 비교하지 않는 글자다. */
function tokens(text: string): Token[] {
  const s = text.normalize('NFKC').replace(/(\d+):00/g, '$1点').replace(/(\d+):(\d+)/g, '$1点$2分').replace(/(\d+)%/g, '百分之$1')
  const out: Token[] = []
  for (const m of s.matchAll(new RegExp(`[${numeral}]+|\\d+|[A-Za-z]+|[^]`, 'gu'))) {
    const raw = m[0], prev = s[m.index - 1] ?? '', next = s[m.index + 1] ?? ''
    const key = numeral.includes(raw[0]) ? toNumber(raw)
      : /^\d+$/.test(raw) ? String(Number(raw))
        : /[A-Za-z]/.test(raw) ? raw.toLowerCase()
          : raw === '里' && /[这那哪]/.test(prev) ? '儿'
            : raw === '儿' && !/[这那哪女]/.test(prev) && !/[子童]/.test(next) ? ''
              : hanOf(raw).length ? same[raw] ?? raw : ''
    out.push({ raw, key })
  }
  return out
}
export function words(text: string): string[] {
  const all = tokens(text).map(t => t.key).filter(Boolean), core = all.filter(k => !optional.has(k))
  return core.length ? core : all
}

export const isPinyin = (answer: string) => !hanOf(answer).length && /[a-zü]/i.test(answer)
/** 성조, 띄어쓰기, ü 표기를 뺀 병음 */
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/v/g, 'u').replace(/[^a-z]/g, '')
export function spell(text: string, pinyin: string[] | undefined) {
  let k = 0
  return plain([...text].map(c => hanOf(c).length ? pinyin?.[k++] ?? '' : c).join(' '))
}

export function missing(answer: string, target: string): { text: string; miss: boolean }[] {
  if (isPinyin(answer)) return [{ text: target, miss: false }]
  const have = words(answer), out: { text: string; miss: boolean }[] = []
  let from = 0
  for (const { raw, key } of tokens(target)) {
    let miss = false
    if (key && !optional.has(key)) {
      const found = have.indexOf(key, from)
      if (found < 0) miss = true; else from = found + 1
    }
    const last = out.at(-1)
    if (last && last.miss === miss) last.text += raw; else out.push({ text: raw, miss })
  }
  return out
}
