import { useSyncExternalStore } from 'react'
import { bump, dayTotal, emptyDoc, merge, stable, tallyKey, toDoc, type Doc, type Tally } from './doc'
import type { Track } from './course'
import { lang, switchTo } from './lang'
import { inTrack, lessons, phraseById } from './lessons'

const legacyIds = {
  lessons: lessons.map(l => l.id),
  phrase: (en: string) => [...phraseById.values()].find(p => p.en.toLowerCase() === en.toLowerCase())?.id
}
// 아주 예전 기록은 영어 문장으로 저장되어 있어 영어 과정에서만 옮길 수 있다
export const readDoc = (raw: unknown) => toDoc(raw, lang === 'en' ? legacyIds : undefined)

export const device = (() => {
  try {
    const saved = localStorage.getItem('haru-device')
    if (saved) return saved
    const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36)).join('')
    localStorage.setItem('haru-device', id)
    return id
  } catch { return 'temp' }
})()

let doc: Doc = emptyDoc()
let saveError = false
const listeners = new Set<() => void>()
const changed = new Set<() => void>() // 이 탭에서 학습해 바뀐 경우만 (동기화 예약용)
const emit = () => listeners.forEach(f => f())
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('haru-doc') : null

function open(name: string, store: string, version = 1): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version)
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(store)) req.result.createObjectStore(store) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
let db: IDBDatabase | null = null
function get(from: IDBDatabase, store: string, key: string) {
  return new Promise<unknown>((resolve, reject) => {
    const req = from.transaction(store).objectStore(store).get(key)
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error)
  })
}
// 페이지를 떠나는 순간 IndexedDB 저장은 취소될 수 있다. localStorage는 즉시 기록되므로 이쪽을 우선한다.
// 공간 부족 등으로 실패하면 옛 값을 지워 IndexedDB의 값을 쓰게 한다.
const FAST = 'haru-doc'
function persist() {
  let fast = false
  try { localStorage.setItem(FAST, JSON.stringify(doc)); fast = true } catch { try { localStorage.removeItem(FAST) } catch { /* 저장소를 쓸 수 없음 */ } }
  if (!db) { if (saveError === fast) { saveError = !fast; emit() } return }
  const failed = () => { if (!fast && !saveError) { saveError = true; emit() } }
  try {
    const tx = db.transaction('kv', 'readwrite')
    tx.objectStore('kv').put(doc, 'doc')
    tx.oncomplete = () => { if (saveError) { saveError = false; emit() } }
    tx.onabort = failed
    tx.commit?.()
  } catch { failed() }
}

function readFast() {
  try { return readDoc(JSON.parse(localStorage.getItem(FAST) ?? 'null')) } catch { return null }
}
export async function load() {
  const fast = readFast()
  if (fast) doc = fast
  try {
    db = await open('haru-english', 'kv')
    const saved = fast ? null : readDoc(await get(db, 'kv', 'doc'))
    if (saved) doc = saved
    else if (!fast) {
      // 같은 주소에서 쓰던 이전 버전의 기록이 있으면 이어받는다
      const old = await open('english-practice', 'learning')
      const raw = await get(old, 'learning', 'progress'), before = readDoc(raw)
      old.close()
      if (raw && !before) switchTo('en')
      if (before) { doc = before; persist() }
    }
  } catch {
    // 여기서 빈 기록을 저장하면 일시적 오류가 기존 기록을 가릴 수 있으므로, 쓸 수 있는지만 확인한다
    try { localStorage.setItem('haru-probe', '1'); localStorage.removeItem('haru-probe') } catch { saveError = true }
  }
  // 뒤로 가기로 되살아난 화면은 그사이 바뀐 기록을 모르므로 새로 연다
  addEventListener('pageshow', e => { if (e.persisted) location.reload() })
  if (channel) channel.onmessage = e => {
    if (e.data === 'cleared') { location.reload(); return } // 다른 탭에서 로그아웃함
    const other = readDoc(e.data)
    if (!other) return
    const next = merge(doc, other)
    if (stable(next) !== stable(doc)) { doc = next; emit() }
  }
}

export const getDoc = () => doc
function commit(next: Doc) { doc = next; persist(); channel?.postMessage(doc); emit() }
export function update(fn: (d: Doc) => Doc) {
  const next = fn(doc)
  if (next === doc) return
  commit(next)
  changed.forEach(f => f())
}
export const tally = (change: (t: Tally) => void) => update(d => bump(d, tallyKey(device, lang), change))
/** 지금 과정의 하루 누계 */
export const totalOf = (d: Doc, date: string) => dayTotal(d, date, lang)
export const setSettings = (s: Partial<Doc['settings']>) => update(d => ({ ...d, settings: { ...d.settings, ...s, at: Date.now() } }))
/** 지금 언어에서 고른 과정. 고르지 않았으면 52주 과정 */
export const trackNow = (d: Doc): Track => d.settings.tracks?.[lang] ?? 'year'
export function setTrack(t: Track) {
  const { [lang]: _, ...rest } = getDoc().settings.tracks ?? {}
  const tracks = t === 'year' ? rest : { ...rest, [lang]: t }
  setSettings({ tracks: Object.keys(tracks).length ? tracks : undefined })
}
export const trackLessons = (t: Track) => inTrack(t).flatMap(w => w.lessons)
/** 서버나 파일에서 온 기록을 합친다 */
export function absorb(other: Doc) {
  const next = merge(doc, other)
  if (stable(next) !== stable(doc)) commit(next)
}
/** 이 기기에서만 지운다(로그아웃·계정 전환). 서버 기록에는 영향이 없다. */
export const clearLocal = () => { doc = emptyDoc(); persist(); channel?.postMessage('cleared'); emit() }
/** 모든 기기에서 지운다. 새 epoch가 이전 기록을 이긴다. */
export const resetAll = () => update(d => ({ ...emptyDoc(Date.now()), settings: { ...d.settings, start: '', startZh: undefined, startJa: undefined, tracks: undefined, at: Date.now() } }))

const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const useDoc = () => useSyncExternalStore(subscribe, getDoc)
export const useSaveError = () => useSyncExternalStore(subscribe, () => saveError)
export const onLocalChange = (f: () => void) => { changed.add(f); return () => { changed.delete(f) } }
