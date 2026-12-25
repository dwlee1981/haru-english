import { course, lang } from './lang'
import { clipName, clipsOf, type Lesson, type Voice } from './course'

const blobs = new Map<string, string>() // 이름 → blob URL
const loading = new Map<string, Promise<string>>()
const player = new Audio()
player.preload = 'auto'
let finish: ((r: Played) => void) | null = null
export type Played = 'end' | 'stopped' | 'error'

// iOS Safari는 서비스 워커 캐시의 구간 요청 재생이 불안정하므로 파일을 통째로 받아 재생한다
export function fetchClip(voice: Voice, text: string): Promise<string> {
  const name = clipName(voice, text)
  const ready = blobs.get(name)
  if (ready) return Promise.resolve(ready)
  let p = loading.get(name)
  if (!p) {
    p = fetch(`./audio/${name}.mp3`).then(async r => {
      if (!r.ok || !/audio/.test(r.headers.get('content-type') ?? '')) throw Error('음원 없음')
      const url = URL.createObjectURL(await r.blob())
      blobs.set(name, url)
      return url
    }).finally(() => loading.delete(name))
    loading.set(name, p)
  }
  return p
}
export const prefetch = (l: Lesson) => Promise.allSettled(clipsOf(l).map(([v, t]) => fetchClip(v, t)))

/** 첫 탭에서 재생 권한을 얻어 두면 이후 자동 재생이 막히지 않는다 */
export function unlock() {
  if (player.src) return
  player.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
  player.play().catch(() => {})
}
let ticket = 0
export function stop() {
  ticket++
  player.pause()
  if ('speechSynthesis' in window) speechSynthesis.cancel()
  const f = finish; finish = null; f?.('stopped')
}
export async function play(voice: Voice, text: string, slow = false): Promise<Played> {
  stop()
  const mine = ticket
  const name = clipName(voice, text)
  let src = blobs.get(name)
  if (!src) {
    try { src = await fetchClip(voice, text) } catch { return mine === ticket ? speak(text, slow) : 'stopped' }
    if (mine !== ticket) return 'stopped'
  }
  return start(src, slow)
}
function start(src: string, slow: boolean): Promise<Played> {
  return new Promise(resolve => {
    finish = resolve
    const done = (r: Played) => { if (finish === resolve) { finish = null; resolve(r) } }
    player.onended = () => done('end')
    player.onerror = () => done('error')
    player.src = src
    player.defaultPlaybackRate = player.playbackRate = slow ? 0.75 : 1
    // 자동 재생이 막힌 경우는 오류가 아니다. 버튼을 누르면 재생된다.
    player.play().catch(e => done((e as Error).name === 'NotAllowedError' || (e as Error).name === 'AbortError' ? 'stopped' : 'error'))
  })
}
// 음원을 받을 수 없을 때는 기기에 내장된 음성을 쓴다
function speak(text: string, slow: boolean): Promise<Played> {
  const native = { en: /^en/, zh: /^(zh|cmn)/, ja: /^ja/ }[lang]
  if (!('speechSynthesis' in window) || !speechSynthesis.getVoices().some(v => native.test(v.lang))) return Promise.resolve('error')
  return new Promise(resolve => {
    finish = resolve
    const done = (r: Played) => { if (finish === resolve) { finish = null; resolve(r) } }
    const u = new SpeechSynthesisUtterance(text)
    u.lang = course.tag; u.rate = slow ? 0.65 : 0.9
    u.onend = () => done('end'); u.onerror = () => done('error')
    speechSynthesis.speak(u)
  })
}
document.addEventListener('visibilitychange', () => { if (document.hidden) stop() })

// ── 음성 인식 (지원 브라우저에서만) ───────────────────────
type Recognizer = {
  lang: string; interimResults: boolean; maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null
  start(): void; stop(): void; abort(): void
}
const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer }
const Recognition = w.SpeechRecognition ?? w.webkitSpeechRecognition
export const canListen = !!Recognition
export function listen(onText: (t: string) => void, onDone: (error?: string) => void) {
  stop()
  const r = new Recognition!()
  r.lang = course.tag; r.interimResults = true; r.maxAlternatives = 1
  let error: string | undefined
  r.onresult = e => onText(Array.from(e.results).map(x => x[0].transcript).join(' ').trim())
  r.onerror = e => { error = e.error }
  r.onend = () => onDone(error)
  try { r.start() } catch { onDone('start') }
  return { stop: () => r.stop(), abort: () => { r.onend = null; r.onresult = null; r.abort() } }
}

// ── 내 목소리 녹음. 기기의 메모리에만 두고 어디에도 보내지 않는다 ──
export const canRecord = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
export async function record() {
  stop()
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), parts: Blob[] = []
  const free = () => stream.getTracks().forEach(t => t.stop())
  try {
    const r = new MediaRecorder(stream)
    r.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
    const ended = new Promise<void>(ok => { r.onstop = () => { free(); ok() } })
    r.start()
    const end = () => { if (r.state !== 'inactive') r.stop() }
    return { finish: async () => { end(); await ended; return URL.createObjectURL(new Blob(parts, { type: r.mimeType })) }, cancel: end }
  } catch (e) { free(); throw e }
}
export const playOwn = (url: string) => { stop(); return start(url, false) }
