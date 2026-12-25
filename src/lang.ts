// 지금 배우는 과정(영어·중국어·일본어). 한 화면에는 한 과정만 불러오므로, 과정을 바꾸면 앱을 새로 연다.
import { prefix, type Lang } from './course'

const KEY = 'haru-course'
const all: Lang[] = ['en', 'zh', 'ja']
const browser = typeof location !== 'undefined' && typeof localStorage !== 'undefined'
/** 수업과 연습 주소(#/learn/z1d1, #/note/zg1)에는 과정이 드러나 있으므로 저장된 선택보다 우선한다 */
const fromHash = (): Lang | undefined => {
  const id = /^#\/(?:learn|practice|note|word|pair|shadow)\/([a-z])[gvs]?\d/.exec(location.hash)?.[1]
  return all.find(l => prefix[l] === id)
}
const remember = (l: Lang) => { try { localStorage.setItem(KEY, l) } catch { /* 저장하지 못하면 다음에 영어로 열린다 */ } }
function pick(): Lang {
  if (!browser) return 'en'
  const linked = fromHash()
  if (linked) { remember(linked); return linked }
  try { const saved = localStorage.getItem(KEY); return all.find(l => l === saved) ?? 'en' } catch { return 'en' }
}
export const lang = pick()

const courses = {
  en: { name: '영어', brand: '하루 영어', tag: 'en-US', html: 'en', first: 'w1d1', start: 'start', hello: 'Hello!' },
  zh: { name: '중국어', brand: '하루 중국어', tag: 'zh-CN', html: 'zh-CN', first: 'z1d1', start: 'startZh', hello: '你好！' },
  ja: { name: '일본어', brand: '하루 일본어', tag: 'ja-JP', html: 'ja', first: 'j1d1', start: 'startJa', hello: 'こんにちは！' }
} as const
export const course = courses[lang]
export const brands = all.map(id => ({ id, brand: courses[id].brand }))

export function switchTo(next: Lang, path = '/') {
  if (next === lang) return
  remember(next)
  location.hash = path; location.reload()
}
if (browser) addEventListener('hashchange', () => { const l = fromHash(); if (l && l !== lang) { remember(l); location.reload() } })
