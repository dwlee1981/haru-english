import { useSyncExternalStore } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { merge, stable } from './doc'
import { absorb, clearLocal, getDoc, onLocalChange, readDoc } from './store'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const configured = !!(url && key)

export type SyncState = { phase: 'off' | 'out' | 'busy' | 'ok' | 'offline' | 'error' | 'recover'; email?: string; at?: number; note?: string }
let state: SyncState = { phase: configured ? 'out' : 'off' }
const subs = new Set<() => void>()
const set = (s: SyncState) => { state = s; subs.forEach(f => f()) }
export const useSync = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => state)

const TOKEN = 'haru-auth', OWNER = 'haru-owner'
let client: Promise<SupabaseClient> | null = null
// 계정을 쓰지 않는 사람은 Supabase 코드를 내려받지 않는다
const connect = () => client ??= import('@supabase/supabase-js').then(({ createClient }) => {
  const c = createClient(url!, key!, { auth: { storageKey: TOKEN, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  c.auth.onAuthStateChange(event => { if (event === 'PASSWORD_RECOVERY') set({ phase: 'recover' }) })
  return c
}).catch(e => { client = null; throw e })

let running: Promise<void> | null = null, again = false
export function sync(): Promise<void> {
  if (!configured) return Promise.resolve()
  if (running) { again = true; return running }
  running = run().finally(() => { running = null; if (again) { again = false; void sync() } })
  return running
}
/** 이 탭이 마지막으로 서버와 맞춘 상태. 서버의 버전이 그대로면 기록 전체를 다시 내려받지 않는다. */
let known: { user: string; revision: number; text: string } | null = null
async function run() {
  let email = state.email
  try {
    const db = await connect()
    const { data: { session } } = await db.auth.getSession()
    if (state.phase === 'recover') return
    if (!session) { set({ phase: 'out' }); return }
    const user = session.user.id
    email = session.user.email
    set({ ...state, phase: 'busy', email })
    // 다른 계정의 기록이 섞이지 않게 한다
    const owner = localStorage.getItem(OWNER)
    if (owner && owner !== user) clearLocal()
    localStorage.setItem(OWNER, user)
    const mine = getDoc(), text = stable(mine)
    if (known?.user === user) {
      if (known.text === text) {
        const { data, error } = await db.from('study_backups').select('revision').eq('owner', user).maybeSingle()
        if (error) throw error
        if (data?.revision === known.revision) { set({ phase: 'ok', email, at: Date.now() }); return }
      } else {
        const revision = known.revision + 1
        const saved = await db.from('study_backups').update({ progress: mine, revision }).eq('owner', user).eq('revision', known.revision).select('revision')
        if (saved.error) throw saved.error
        if (saved.data.length) { known = { user, revision, text }; set({ phase: 'ok', email, at: Date.now() }); return }
      }
    }
    // 처음이거나 그 사이 다른 기기가 저장했다면 기록 전체를 받아 합친다
    for (let tries = 0; tries < 4; tries++) {
      const { data, error } = await db.from('study_backups').select('revision,progress').eq('owner', user).maybeSingle()
      if (error) throw error
      const remote = data ? readDoc(data.progress) : null
      if (data && !remote) throw Error('서버의 기록 형식을 읽을 수 없습니다. 앱을 새로고침해 최신 버전인지 확인하세요.')
      const next = remote ? merge(getDoc(), remote) : getDoc()
      absorb(next)
      const merged = stable(next)
      if (data && merged === stable(data.progress)) { known = { user, revision: data.revision, text: merged }; set({ phase: 'ok', email, at: Date.now() }); return }
      const row = { progress: next, revision: (data?.revision ?? 0) + 1 }
      const saved = data
        ? await db.from('study_backups').update(row).eq('owner', user).eq('revision', data.revision).select('revision')
        : await db.from('study_backups').insert({ ...row, owner: user }).select('revision')
      if (!saved.error && saved.data?.length) { known = { user, revision: row.revision, text: merged }; set({ phase: 'ok', email, at: Date.now() }); return }
      // 그 사이 다른 기기가 저장했다면(버전 불일치·중복 생성) 다시 읽어 합친다
      if (saved.error && saved.error.code !== '23505') throw saved.error
    }
    throw Error('다른 기기와 동시에 저장하고 있습니다. 잠시 후 자동으로 다시 시도합니다.')
  } catch (e) {
    const message = (e as { message?: string })?.message ?? ''
    if (!navigator.onLine || /fetch|network|load failed/i.test(message)) set({ phase: 'offline', email })
    else set({ phase: 'error', email, note: message })
  }
}

// 학습 중에는 몇 초마다 기록이 바뀐다. 1분에 한 번으로 모아 보내고, 수업을 나가거나 화면을 가리면 바로 보낸다.
const EVERY = 60000
let timer = 0
const flush = () => { clearTimeout(timer); timer = 0; void sync() }
export function startSync() {
  if (!configured) return
  onLocalChange(() => { if (signedIn() && !timer) timer = window.setTimeout(flush, EVERY) })
  addEventListener('hashchange', () => { if (timer) { clearTimeout(timer); timer = window.setTimeout(flush, 800) } })
  document.addEventListener('visibilitychange', () => { if (signedIn()) flush() })
  addEventListener('online', () => { if (signedIn()) void sync() })
  if (signedIn() || /access_token|code=|type=recovery/.test(location.hash + location.search)) void sync()
}
const signedIn = () => { try { return !!localStorage.getItem(TOKEN) } catch { return false } }

const explain = (message: string) =>
  /invalid login/i.test(message) ? '이메일이나 비밀번호가 맞지 않습니다.'
    : /not confirmed/i.test(message) ? '메일함에서 확인 링크를 먼저 눌러 주세요.'
      : /already registered/i.test(message) ? '이미 가입한 이메일입니다. 로그인해 주세요.'
        : /signups? not allowed|disabled/i.test(message) ? '새 계정 만들기가 닫혀 있습니다.'
          : /rate limit|too many|security purposes/i.test(message) ? '요청이 많았습니다. 잠시 후 다시 시도해 주세요.'
            : /password.*(least|short|weak)/i.test(message) ? '비밀번호를 더 길게 정해 주세요.'
              : /fetch|network|load failed/i.test(message) ? '인터넷 연결을 확인해 주세요. 학습은 계속할 수 있습니다.' : message
const home = () => location.origin + location.pathname
async function attempt<T extends { error: { message: string } | null }>(task: (c: SupabaseClient) => Promise<T>): Promise<T> {
  let r: T
  try { r = await task(await connect()) } catch (e) { throw Error(explain((e as Error).message)) }
  if (r.error) throw Error(explain(r.error.message))
  return r
}
export async function signIn(email: string, password: string) {
  await attempt(c => c.auth.signInWithPassword({ email, password })); await sync()
}
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data } = await attempt(c => c.auth.signUp({ email, password, options: { emailRedirectTo: home() } }))
  if (data.session) await sync()
  return !!data.session
}
export const sendReset = (email: string) => attempt(c => c.auth.resetPasswordForEmail(email, { redirectTo: home() }))
export async function setPassword(password: string) {
  await attempt(c => c.auth.updateUser({ password })); set({ phase: 'out' }); await sync()
}
export async function signOut(force = false) {
  await sync()
  if (state.phase !== 'ok' && !force) return false // 아직 서버에 없는 기록이 있을 수 있다
  clearTimeout(timer); timer = 0; known = null
  const c = await connect()
  await c.auth.signOut({ scope: 'local' })
  localStorage.removeItem(OWNER)
  clearLocal(); set({ phase: 'out' })
  return true
}
