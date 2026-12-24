// 지금 배우는 과정(영어·중국어). 한 화면에는 한 과정만 불러오므로, 과정을 바꾸면 앱을 새로 연다.
import { prefix, type Lang } from './course'

const KEY = 'haru-course'
const browser = typeof location !== 'undefined' && typeof localStorage !== 'undefined'
/** 수업 주소(#/learn/z1d1)에는 과정이 드러나 있으므로 저장된 선택보다 우선한다 */
const fromHash = (): Lang | undefined => {
  const id = /^#\/(?:learn|practice)\/([a-z])\d/.exec(location.hash)?.[1]
  return id === prefix.zh ? 'zh' : id === prefix.en ? 'en' : undefined
}
const remember = (l: Lang) => { try { localStorage.setItem(KEY, l) } catch { /* 저장하지 못하면 다음에 영어로 열린다 */ } }
function pick(): Lang {
  if (!browser) return 'en'
  const linked = fromHash()
  if (linked) { remember(linked); return linked }
  try { return localStorage.getItem(KEY) === 'zh' ? 'zh' : 'en' } catch { return 'en' }
}
export const lang = pick()

const courses = {
  en: { name: '영어', brand: '하루 영어', tag: 'en-US', html: 'en', first: 'w1d1', start: 'start', hello: 'Hello!' },
  zh: { name: '중국어', brand: '하루 중국어', tag: 'zh-CN', html: 'zh-CN', first: 'z1d1', start: 'startZh', hello: '你好！' }
} as const
export const course = courses[lang]
export const brands = (['en', 'zh'] as const).map(id => ({ id, brand: courses[id].brand }))

export function switchTo(next: Lang, path = '/') {
  if (next === lang) return
  remember(next)
  location.hash = path; location.reload()
}
if (browser) addEventListener('hashchange', () => { const l = fromHash(); if (l && l !== lang) { remember(l); location.reload() } })
