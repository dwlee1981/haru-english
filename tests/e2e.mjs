// 실제 브라우저 전체 흐름 시험. 사용: npm run e2e [시나리오...]
// Supabase는 메모리 모의 서버로 대신한다. 실제 프로젝트에는 접속하지 않는다.
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { clipName, clipsOf, parseWeek, tileOf, weekFiles } from '../src/course.ts'
import { source } from '../scripts/clips.mjs'

const out = process.env.E2E_OUT ?? join(tmpdir(), 'haru-e2e'), dist = join(out, 'dist'), shots = join(out, 'shots')
mkdirSync(shots, { recursive: true })
const lessons = weekFiles(readdirSync('src/content')).flatMap(w => parseWeek(readFileSync(`src/content/w${w}.txt`, 'utf8'), w).lessons)
const china = weekFiles(readdirSync('src/content/zh')).flatMap(w => parseWeek(readFileSync(`src/content/zh/w${w}.txt`, 'utf8'), w, 'zh').lessons)
const japan = weekFiles(readdirSync('src/content/ja')).flatMap(w => parseWeek(readFileSync(`src/content/ja/w${w}.txt`, 'utf8'), w, 'ja').lessons)
/** 병음이나 후리가나를 뺀 글자만 읽는다 */
const plain = loc => loc.evaluate(e => { const c = e.cloneNode(true); c.querySelectorAll('rt').forEach(x => x.remove()); return c.textContent })

// ── 모의 Supabase: 로그인, 본인 행만 조회, 버전이 맞을 때만 갱신 ──
const rows = new Map(), traffic = []
const listen = h => new Promise(r => { const s = createServer(h).listen(0, '127.0.0.1', () => r([s, s.address().port])) })
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
const [api, apiPort] = await listen(async (q, s) => {
  let body = ''; for await (const c of q) body += c
  const url = new URL(q.url, 'http://x'), send = (code, v) => { s.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }); s.end(JSON.stringify(v)) }
  if (q.method === 'OPTIONS') return send(200, {})
  if (url.pathname === '/auth/v1/token') {
    const { email, password } = JSON.parse(body)
    if (password !== 'test-password') return send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
    const exp = Math.floor(Date.now() / 1000) + 3600 * 24 * 30
    return send(200, { access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: email, exp })}.x`, token_type: 'bearer', expires_in: 3600 * 24 * 30, expires_at: exp, refresh_token: 'r', user: { id: email, email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' } })
  }
  if (url.pathname.startsWith('/auth')) return send(200, {})
  const me = (() => { try { return JSON.parse(Buffer.from(q.headers.authorization.split('.')[1], 'base64url')).sub } catch { return null } })()
  if (!me) return send(401, { message: 'no' })
  const row = rows.get(me), only = url.searchParams.get('select')?.split(',')
  if (q.method === 'GET') { traffic.push([me, only.includes('progress') ? '전체' : '버전']); return send(200, row ? [Object.fromEntries(only.map(k => [k, row[k]]))] : []) }
  const v = JSON.parse(body); traffic.push([me, '저장'])
  if (q.method === 'POST') { if (row) return send(409, { code: '23505', message: 'dup' }); rows.set(me, v); return send(201, [{ revision: v.revision }]) }
  if (!row || `eq.${row.revision}` !== url.searchParams.get('revision')) return send(200, [])
  rows.set(me, { ...row, ...v }); send(200, [{ revision: v.revision }])
})
execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'], { stdio: 'inherit', env: { ...process.env, VITE_SUPABASE_URL: `http://127.0.0.1:${apiPort}`, VITE_SUPABASE_PUBLISHABLE_KEY: 'test' } })
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }
const [web, port] = await listen((q, s) => {
  const p = join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname)), f = existsSync(p) && statSync(p).isDirectory() ? join(p, 'index.html') : p
  if (!existsSync(f)) { s.writeHead(404); return s.end() }
  s.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }); s.end(readFileSync(f))
})
const base = `http://127.0.0.1:${port}/`
const browser = await chromium.launch({ channel: process.env.E2E_BROWSER ?? 'msedge', args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
const errors = []
async function open(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 740 }, hasTouch: true, locale: 'ko-KR', ...options })
  // 어느 음원이 재생되었는지 알 수 있게 파일 이름을 남긴다
  await ctx.addInitScript(() => {
    const names = new WeakMap(), urls = {}, get = window.fetch, make = URL.createObjectURL, play = HTMLMediaElement.prototype.play
    window.fetch = async (...a) => { const r = await get(...a), m = /audio\/(\w+)\.mp3/.exec(String(a[0])), read = r.blob.bind(r); if (m) r.blob = async () => { const b = await read(); names.set(b, m[1]); return b }; return r }
    URL.createObjectURL = b => { const url = make.call(URL, b); if (names.has(b)) urls[url] = names.get(b); return url }
    HTMLMediaElement.prototype.play = function () { if (urls[this.src]) window.__clip = urls[this.src]; return play.call(this) }
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to (load resource|fetch)/.test(m.text())) errors.push(m.text()) })
  await page.goto(base); await page.locator('h1').waitFor()
  return { ctx, page }
}
const click = (page, name, exact = false) => page.getByRole('button', { name, exact }).first().click()
const shot = (page, name) => page.screenshot({ path: join(shots, name + '.png') })
async function fits(page, label) {
  const over = await page.evaluate(() => {
    const w = document.documentElement.clientWidth
    return document.documentElement.scrollWidth > w ? [...document.querySelectorAll('main *,header *')].filter(e => e.getBoundingClientRect().right > w + 1).map(e => e.outerHTML.slice(0, 120)) : []
  })
  assert.deepEqual(over, [], '가로 넘침: ' + label)
}
/** 화면 제목을 보고 알맞은 행동을 하며 수업을 끝까지 진행한다 */
async function finishLesson(page, lesson, { miss = [], snap = '', until = 99 } = {}) {
  for (let n = 0; n < until; n++) {
    const h = await page.locator('.stage h2').first().textContent()
    if (snap) { await fits(page, h); await shot(page, `${snap}-${String(n).padStart(2, '0')}`) }
    if (/완료$/.test(h)) return n
    if (h === '대화 듣기') {
      await click(page, '소리 없이 대본으로 보기'); await page.locator('.option', { hasText: lesson.quiz.options[0] }).click(); await click(page, '계속', true)
    } else if (h === '새 표현') {
      const en = await plain(page.locator('.stage .phrase')), p = lesson.phrases.find(p => p.en === en)
      await click(page, '문장 만들어 보기')
      if (snap) { await fits(page, '단어 놓기'); await shot(page, `${snap}-${String(n).padStart(2, '0')}-tiles`) }
      for (const w of p.words.map(tileOf).filter(Boolean)) {
        const tiles = await page.locator('.tiles .tile:not([disabled])').all()
        for (const x of tiles) if (await plain(x) === w) { await x.click(); break }
      }
      await click(page, '계속', true)
    } else if (/바꿔 말해|로 말해 보세요|한 번 더/.test(h)) {
      const cue = await page.locator('.cue').textContent()
      const p = ({ z: china, j: japan }[lesson.id[0]] ?? lessons).flatMap(l => l.phrases).find(p => p.swapKo === cue || p.ko === cue)
      await page.locator('input.field').fill(miss.includes(p.id) ? 'banana' : p.swapKo === cue ? p.swapEn : p.en); await page.keyboard.press('Enter')
      await page.locator('.result').waitFor(); await click(page, '계속', true)
    } else if (h === '역할극') {
      await click(page, '역할극 시작')
      for (;;) {
        const next = page.getByRole('button', { name: /넘어가기|예시와 비교하기|뜻이 통했어요|^계속$/ }).first()
        const name = await next.textContent()
        // 상대 말은 저절로 넘어가므로 버튼이 바뀌는 순간은 다시 확인한다
        await next.click({ timeout: 1500 }).catch(() => {})
        if (name === '계속') break
      }
    } else if (h === '읽고 찾기') { await page.locator('.option', { hasText: lesson.read.quiz.options[0] }).click(); await click(page, '계속', true) }
    else if (h === '실전 과제') {
      await page.locator('textarea').fill(lesson.mission.sample); await click(page, '예시와 비교하기')
      for (const c of await page.locator('.checks input').all()) await c.check()
      if (snap) { await fits(page, '점검'); await shot(page, snap + '-check') }
      await click(page, '수업 마치기')
    } else throw Error('모르는 화면: ' + h)
    await page.waitForTimeout(60)
  }
}
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('haru-doc')) ?? new Promise(r => { const q = indexedDB.open('haru-english'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('doc'); g.onsuccess = () => { q.result.close(); r(g.result) } } }))
async function login(page, email, password = 'test-password') {
  await page.goto(base + '#/settings'); await page.getByLabel('이메일').fill(email); await page.getByLabel('비밀번호', { exact: true }).fill(password); await click(page, '로그인', true)
}
const saved = page => page.getByText('저장됨.').waitFor()

/** 문형, 단어, 소리 구별, 받아쓰기, 따라 말하기, 약한 표현을 차례로 끝까지 한다 */
async function practiceAll(lang, p, brand) {
  const { extra, lessons: mine } = source(lang), { page, ctx } = await open({ viewport: { width: 320, height: 640 }, permissions: ['microphone'] }), name = lang + '-drill-'
  if (lang !== 'en') { await click(page, brand); await page.waitForFunction(b => document.title === b, brand); await page.locator('h1').waitFor() }
  await page.goto(base + '#/drills'); await page.getByRole('heading', { name: '연습', exact: true }).waitFor(); await fits(page, '연습'); await shot(page, name + 'hub')
  await page.getByText('수업을 하나 마치면 열려요').waitFor()
  // 문형: 설명 → 고르기 → 어순 → 두 번 떠올리기
  await click(page, '문형 노트 시작'); const note = extra.notes[0]
  await page.getByRole('heading', { name: note.title }).waitFor(); await fits(page, '문형'); await shot(page, name + 'note')
  await click(page, '써 보기'); await page.locator('.option').getByText(note.quiz.options[0], { exact: true }).click(); await fits(page, '문형 문제'); await shot(page, name + 'note-quiz'); await click(page, '계속', true)
  for (const w of note.examples[3].words.map(tileOf).filter(Boolean)) for (const x of await page.locator('.tiles .tile:not([disabled])').all()) if (await plain(x) === w) { await x.click(); break }
  await click(page, '계속', true)
  for (const e of note.examples.slice(0, 2)) { assert.equal(await page.locator('.cue').textContent(), e.ko); await page.locator('input.field').fill(e.en); await page.keyboard.press('Enter'); await page.getByText('맞았어요!').waitFor(); await click(page, '계속', true) }
  await page.getByRole('heading', { name: note.title + ' 완료' }).waitFor(); await fits(page, '문형 완료'); await shot(page, name + 'note-done')
  let d = await stored(page); assert.ok(d.lessons[note.id].done); assert.equal(d.cards[note.id].streak, 0); assert.equal(d.cards[note.id].miss, false)
  // 단어: 일부러 하나를 틀리면 그 단어만 약한 표현이 된다
  await page.goto(base + '#/words'); await fits(page, '단어 목록'); await shot(page, name + 'words'); const topic = extra.topics[0]; await page.locator('.week[open] a').first().click()
  await page.getByRole('heading', { name: '눌러서 듣고 따라 해 보세요' }).waitFor(); await fits(page, '단어'); await shot(page, name + 'word')
  let wrong = ''
  for (let part = 0; part < 2; part++) {
    await click(page, '소리로 확인하기')
    for (let i = 0; i < 5; i++) {
      const options = await page.locator('.option').allTextContents(); if (wrong || part || i) { // 소리로만 묻으므로 재생한 음원에서 정답을 찾는다
        const w = await heard(page, topic.words); await page.locator('.option').getByText(w.ko, { exact: true }).click()
      } else { const w = await heard(page, topic.words); wrong = w.id; await page.locator('.option').getByText(options.find(o => o !== w.ko), { exact: true }).click(); await fits(page, '단어 문제'); await shot(page, name + 'word-quiz') }
      await click(page, '계속', true); await page.waitForTimeout(40)
    }
  }
  await page.getByRole('heading', { name: topic.title + ' 완료' }).waitFor(); d = await stored(page)
  assert.equal(Object.keys(d.cards).length, 11); assert.deepEqual(Object.entries(d.cards).filter(([, c]) => c.miss).map(([id]) => id), [wrong])
  // 소리 구별: 모두 맞히면 완료
  await page.goto(base + '#/sounds'); await fits(page, '소리 목록'); await shot(page, name + 'sounds'); const set = extra.pairSets[0]; await page.locator('.plain-list a').first().click()
  await page.locator('.pairs').waitFor(); await fits(page, '소리 설명'); await shot(page, name + 'pair'); await click(page, '듣고 구별하기')
  const sides = set.pairs.flat()
  for (let i = 0; i < 10; i++) { const x = await heard(page, sides.map(s => ({ en: s.text, ...s }))); await page.locator('.sides').getByText(x.ko, { exact: true }).click(); await page.getByText('맞았어요.').waitFor(); if (!i) { await fits(page, '소리 문제'); await shot(page, name + 'pair-quiz') } await click(page, '계속', true); await page.waitForTimeout(40) }
  await page.getByRole('heading', { name: '10개 중 10개' }).waitFor(); assert.ok((await stored(page)).lessons[set.id].done)
  // 받아쓰기
  await page.goto(base + '#/dictation'); const lines = [note.card, ...topic.words].flatMap(x => [x.en, x.swapEn])
  for (let i = 0; i < 6; i++) { const x = await heard(page, lines.map(en => ({ en }))); await page.locator('input.field').fill(i ? x.en : lang === 'en' ? 'banana' : lang === 'zh' ? '香蕉' : 'ばなな'); await page.keyboard.press('Enter'); await page.locator('.result').waitFor(); if (!i) { await fits(page, '받아쓰기'); await shot(page, name + 'dictation') } await click(page, '계속', true); await page.waitForTimeout(40) }
  await page.getByText('6개 중 5개를 정확히').waitFor()
  // 약한 표현: 맞혀도 복습 날짜는 그대로다
  const due = (await stored(page)).cards[wrong].due; await page.goto(base + '#/weak'); await page.locator('.cue').waitFor(); await click(page, '힌트 보기'); const head = await page.locator('.hint b').textContent(); assert.ok(head.replace(' …', '').length < topic.words.find(w => w.id === wrong).en.length + 1, '힌트에 답이 모두 드러남: ' + head); await fits(page, '힌트')
  await page.locator('input.field').fill(topic.words.find(w => w.id === wrong).en); await page.keyboard.press('Enter'); await page.getByText('맞았어요!').waitFor(); assert.equal((await stored(page)).cards[wrong].due, due)
  // 수업을 마치면 그 대화를 따라 말할 수 있다
  await page.goto(base + `#/learn/${p}1d1`); await finishLesson(page, mine[0]); await click(page, '이 대화 따라 말하기'); await page.getByRole('heading', { name: '듣고 그대로 따라 말해 보세요' }).waitFor(); await fits(page, '따라 말하기')
  await click(page, '내 목소리 녹음'); await page.getByText('녹음 중이에요').waitFor(); await page.waitForTimeout(400); await click(page, '녹음 끝내기'); await page.getByRole('button', { name: '내 목소리 듣기' }).waitFor(); await fits(page, '녹음 뒤'); await shot(page, name + 'shadow')
  for (let i = 0; i < mine[0].lines.length; i++) { await click(page, '다음 문장'); await page.waitForTimeout(40) }
  await page.getByRole('heading', { name: '따라 말하기 끝' }).waitFor()
  await page.goto(base + '#/growth'); await page.getByText('30개 중 1개').waitFor(); await fits(page, '성장'); await page.goto(base + '#/'); await page.getByText('오늘 연습 5개를 마쳤어요').waitFor(); await fits(page, '오늘'); await shot(page, name + 'today')
  // 화면 크기, 다크 모드, 글자 확대
  const all = ['', 'drills', 'notes', 'words', 'sounds', 'review', `note/${p}g21`, `word/${p}v9`, `pair/${p}s1`, `shadow/${p}1d1`, 'dictation', 'weak']
  for (const width of [375, 768, 1024, 1920]) { await page.setViewportSize({ width, height: 800 }); for (const x of all) { await page.goto(base + '#/' + x); await page.waitForTimeout(50); await fits(page, `${x} ${width}`); if (width === 1024) await shot(page, name + 'pc-' + x.replace('/', '-')) } }
  await page.setViewportSize({ width: 375, height: 740 }); await page.emulateMedia({ colorScheme: 'dark' }); for (const x of ['drills', `note/${p}g21`, `pair/${p}s1`, `word/${p}v9`]) { await page.goto(base + '#/' + x); await page.waitForTimeout(80); await shot(page, name + 'dark-' + x.replace('/', '-')) }
  await page.addStyleTag({ content: 'html{font-size:200%}' }); for (const x of all) { await page.goto(base + '#/' + x); await page.waitForTimeout(60); await fits(page, `${x} 글자 200%`); await shot(page, name + '200-' + x.replace('/', '-')); const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetHeight < 48).map(b => b.textContent)); assert.deepEqual(small, []) }
  await ctx.close()
}
/** 지금 화면이 요청한 음원의 이름으로 어느 문장이 들렸는지 알아낸다 */
async function heard(page, list) {
  for (let i = 0; i < 60; i++) {
    const name = await page.evaluate(() => window.__clip), hit = name && list.find(x => ['f', 'm'].some(v => clipName(v, x.en) === name))
    if (hit) { await page.evaluate(() => { window.__clip = '' }); return hit }
    await page.waitForTimeout(50)
  }
  throw Error('재생한 음원을 알 수 없음')
}
const scenarios = {
  async 저장직후이탈() {
    // 답한 바로 그 순간 페이지를 떠나도 단계가 남아야 한다
    const { page, ctx } = await open()
    await page.goto(base + '#/learn/w1d1'); await click(page, '소리 없이 대본으로 보기')
    await page.locator('.option', { hasText: lessons[0].quiz.options[0] }).click()
    await Promise.all([page.waitForNavigation(), page.evaluate(() => { [...document.querySelectorAll('button')].find(b => b.textContent === '계속').click(); location.reload() })])
    await page.getByRole('heading', { name: '새 표현' }).waitFor()
    // 빠른 저장소가 비워져도 IndexedDB에서 되살아난다
    await page.waitForTimeout(500); await page.evaluate(() => localStorage.removeItem('haru-doc')); await page.reload()
    await page.getByRole('heading', { name: '새 표현' }).waitFor(); await ctx.close()
  },
  async 업무수업() {
    const { page, ctx } = await open()
    for (const id of ['w16d7', 'w24d4', 'w38d2', 'w45d5', 'w52d7']) {
      const l = lessons.find(x => x.id === id)
      await page.goto(base + '#/learn/' + id); await finishLesson(page, l, { snap: id }); assert.ok((await stored(page)).lessons[id].done)
    }
    await page.goto(base + '#/course'); await page.getByRole('heading', { name: '업무 소통' }).waitFor(); await ctx.close()
  },
  async 진단상한() {
    const { page, ctx } = await open()
    await page.goto(base + '#/placement'); await click(page, '시작하기')
    // 모두 맞히면 마지막 진단 주차 다음인 41주차를 권한다
    for (let i = 0; i < 20; i++) {
      const q = await page.locator('.ask').textContent()
      const l = lessons.find(x => x.day === 6 && x.quiz.q === q), p = lessons.flatMap(x => x.phrases).find(x => q.includes(`“${x.ko}”`))
      await page.locator('.option').getByText(l ? l.quiz.options[0] : p.en, { exact: true }).click(); await click(page, '계속', true); await page.waitForTimeout(60)
    }
    await page.getByRole('heading', { name: '41주차부터 시작해 보세요' }).waitFor(); await ctx.close()
  },
  async 수업과복습() {
    const { page, ctx } = await open({ viewport: { width: 320, height: 640 } })
    await shot(page, 'welcome'); await fits(page, '첫 화면')
    await click(page, '처음부터 시작하기')
    await finishLesson(page, lessons[0], { until: 3 })
    await page.reload() // 중간에 새로고침해도 같은 단계
    assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'), '3')
    await finishLesson(page, lessons[0], { miss: ['w1d1p2'], snap: 'lesson' })
    let d = await stored(page)
    assert.ok(d.lessons.w1d1.done); assert.equal(Object.keys(d.cards).length, 3); assert.equal(d.cards.w1d1p2.miss, true)
    await click(page, '오늘은 여기까지'); await page.getByRole('heading', { name: lessons[1].title }).waitFor(); await shot(page, 'today-320')
    // 다음 날
    await page.clock.install({ time: Date.now() + 864e5 }); await page.goto(base + '#/growth'); await page.reload()
    await page.getByRole('heading', { name: '성장' }).waitFor(); await fits(page, '성장'); await shot(page, 'growth')
    await page.goto(base); await click(page, '복습 3개로 몸풀기')
    await page.locator('.cue').waitFor(); assert.equal(await page.locator('.cue').textContent(), lessons[0].phrases[1].ko) // 틀린 표현부터
    await page.locator('input.field').fill("We'll take it to going"); await page.keyboard.press('Enter'); await page.locator('.result').waitFor(); await shot(page, 'recall-wrong')
    await page.locator('.dock button').first().click()
    await page.locator('input.field').fill('Can I get a latte'); await page.keyboard.press('Enter'); await click(page, '계속', true)
    await click(page, '힌트 보기'); await page.locator('input.field').fill('Could I get it iced'); await page.keyboard.press('Enter'); await click(page, '계속', true)
    await page.getByRole('heading', { name: '한 번 더 해 볼까요?' }).waitFor()
    for (let i = 0; i < 2; i++) { await click(page, '모르겠어요'); await click(page, '계속', true) }
    await page.getByRole('heading', { name: '복습 끝' }).waitFor()
    d = await stored(page)
    const gap = id => Math.round((Date.parse(d.cards[id].due) - Date.parse(new Date(Date.now() + 864e5 + 9 * 36e5).toISOString().slice(0, 10))) / 864e5)
    assert.deepEqual([gap('w1d1p1'), gap('w1d1p2'), gap('w1d1p3')], [3, 1, 1])
    await click(page, '수업으로 계속'); await page.getByRole('heading', { name: '대화 듣기' }).waitFor()
    await page.goBack(); await ctx.close()
  },
  async 소리와오프라인() {
    const { page, ctx } = await open()
    await click(page, '처음부터 시작하기'); await page.getByRole('heading', { name: '대화 듣기' }).waitFor()
    await click(page, '대화 재생'); await page.locator('.beads .on').waitFor()
    await page.getByText(lessons[0].quiz.q).waitFor({ timeout: 40000 }) // 6문장을 끝까지 재생해야 문제가 나온다
    await page.locator('.option', { hasText: lessons[0].quiz.options[0] }).click()
    assert.deepEqual((await stored(page)).days && Object.values(Object.values((await stored(page)).days)[0])[0].L, [1, 1])
    await click(page, '계속', true); await page.getByRole('heading', { name: '새 표현' }).waitFor() // 여기까지 왔다면 이후 유실은 저장 문제다
    await page.evaluate(() => navigator.serviceWorker.ready); await page.goto(base); await page.reload(); await page.locator('h1').waitFor()
    await page.waitForFunction(async n => (await (await caches.open('haru-audio')).keys()).length >= n, 10)
    // 다음 4주치만 저장한다
    const near = new Set(lessons.slice(0, 28).flatMap(clipsOf).map(c => c.join('|'))).size
    await page.goto(base + '#/settings'); await click(page, '다음 4주 음원 받기'); await page.getByText('다음 4주치를 받았습니다').waitFor({ timeout: 30000 })
    assert.equal(await page.evaluate(async () => (await (await caches.open('haru-audio')).keys()).length), near)
    await page.goto(base)
    await ctx.setOffline(true); await page.reload(); await page.locator('h1').waitFor()
    await click(page, '이어서 하기').catch(async e => { await shot(page, 'offline-fail'); throw Error(e.message + '\n화면: ' + await page.locator('body').innerText() + '\n' + JSON.stringify(await stored(page))) }); await page.getByRole('heading', { name: '새 표현' }).waitFor()
    await click(page, '듣기', true).catch(() => {}); await page.waitForTimeout(500)
    assert.equal(await page.getByText('소리를 재생할 수 없습니다').count(), 0)
    await ctx.close()
  },
  async 기기간동기화() {
    const phone = await open(), pc = await open({ viewport: { width: 1280, height: 800 }, hasTouch: false })
    await login(phone.page, 'a@test', 'wrong'); await phone.page.getByText('이메일이나 비밀번호가 맞지 않습니다').waitFor()
    // 두 기기가 로그인 전에 따로 학습한 기록이 합쳐진다
    await phone.page.goto(base + '#/learn/w1d1'); await finishLesson(phone.page, lessons[0])
    await pc.page.goto(base + '#/learn/w1d2'); await finishLesson(pc.page, lessons[1], { until: 5 })
    await login(phone.page, 'a@test'); await saved(phone.page); await fits(phone.page, '설정'); await shot(phone.page, 'settings')
    await login(pc.page, 'a@test'); await saved(pc.page)
    await click(phone.page, '지금 맞추기'); await saved(phone.page)
    await phone.page.waitForFunction(() => JSON.parse(localStorage.getItem('haru-doc')).lessons.w1d2?.step === 5)
    const [a, b] = [await stored(phone.page), await stored(pc.page)]
    assert.ok(b.lessons.w1d1.done); assert.equal(Object.keys(b.cards).length, Object.keys(a.cards).length); assert.equal(Object.keys(Object.values(a.days)[0]).length, 2)
    await pc.page.goto(base + '#/'); await click(pc.page, '이어서 하기'); assert.equal(await pc.page.getByRole('progressbar').getAttribute('aria-valuenow'), '5')
    // 오프라인 학습 후 다시 연결
    await phone.ctx.setOffline(true); await phone.page.goto(base + '#/learn/w1d3').catch(() => {}); await finishLesson(phone.page, lessons[2], { until: 2 })
    await phone.ctx.setOffline(false); await phone.page.waitForTimeout(300); await phone.page.goto(base + '#/settings'); await saved(phone.page)
    for (let i = 0; i < 40 && !rows.get('a@test').progress.lessons.w1d3; i++) await phone.page.waitForTimeout(250)
    assert.equal(rows.get('a@test').progress.lessons.w1d3.step, 2)
    // 초기화는 다른 기기의 옛 기록을 이긴다
    phone.page.on('dialog', d => d.accept()); await click(phone.page, '전체 초기화'); await phone.page.getByText('기록을 초기화했습니다').waitFor()
    for (let i = 0; i < 40 && Object.keys(rows.get('a@test').progress.lessons).length; i++) await phone.page.waitForTimeout(250)
    await pc.page.goto(base + '#/settings'); await pc.page.reload(); await saved(pc.page)
    assert.deepEqual((await stored(pc.page)).lessons, {}); assert.deepEqual(rows.get('a@test').progress.cards, {})
    // 로그아웃하면 기기가 비고, 다른 계정에 섞이지 않는다
    await pc.page.goto(base + '#/learn/w1d1'); await finishLesson(pc.page, lessons[0], { until: 1 }); await pc.page.goto(base + '#/settings')
    await click(pc.page, '로그아웃'); await pc.page.getByLabel('이메일').waitFor(); assert.deepEqual((await stored(pc.page)).lessons, {})
    await login(pc.page, 'b@test'); await saved(pc.page); assert.deepEqual(rows.get('b@test').progress.lessons, {}); assert.equal(rows.get('a@test').progress.lessons.w1d1.step, 1)
    await phone.ctx.close(); await pc.ctx.close()
  },
  async 동기화전송량() {
    const { page, ctx } = await open(), mine = () => traffic.filter(([me]) => me === 'c@test').map(([, kind]) => kind)
    await login(page, 'c@test'); await saved(page); const first = mine().length
    // 학습하는 동안에는 모아 두었다가, 수업을 나가면 한 번에 저장한다
    await page.goto(base + '#/learn/w1d1'); await finishLesson(page, lessons[0], { until: 4 }); await page.waitForTimeout(6500)
    assert.deepEqual(mine().slice(first).filter(k => k !== '버전').length <= 1, true, mine().join())
    await page.goto(base + '#/'); for (let i = 0; i < 40 && rows.get('c@test').progress.lessons.w1d1?.step !== 4; i++) await page.waitForTimeout(100)
    assert.equal(rows.get('c@test').progress.lessons.w1d1.step, 4)
    // 바뀐 것이 없으면 버전만 확인하고 기록 전체는 다시 받지 않는다
    const before = mine().length; await page.goto(base + '#/settings'); await click(page, '지금 맞추기'); await page.waitForTimeout(400); await saved(page)
    assert.deepEqual(mine().slice(before), ['버전']); assert.equal(mine().filter(k => k === '전체').length, 1)
    // 다른 기기가 저장했다면 받아서 합친다
    const row = rows.get('c@test'); rows.set('c@test', { ...row, revision: row.revision + 1, progress: { ...row.progress, lessons: { ...row.progress.lessons, w9d9: { step: 1, at: 1 } } } })
    await click(page, '지금 맞추기'); await page.waitForFunction(() => JSON.parse(localStorage.getItem('haru-doc')).lessons.w9d9); assert.equal(mine().filter(k => k === '전체').length, 2)
    await ctx.close()
  },
  async 연습영어() { await practiceAll('en', 'w', '하루 영어') },
  async 연습중국어() { await practiceAll('zh', 'z', '하루 중국어') },
  async 연습일본어() { await practiceAll('ja', 'j', '하루 일본어') },
  async 이어서복습() {
    const { page, ctx } = await open()
    // 밀린 표현이 많으면 12개씩 끊어 하고, 하루 권장량까지는 더 하기를 먼저 권한다
    await page.goto(base + '#/growth'); await page.evaluate(() => { const cards = {}; for (let w = 1; w <= 3; w++) for (let d = 1; d <= 6; d++) for (const p of [1, 2, 3]) cards[`w${w}d${d}p${p}`] = { due: '2026-01-01', streak: 0, miss: false, at: 1 }; localStorage.setItem('haru-doc', JSON.stringify({ v: 2, epoch: 0, settings: { goal: 20, input: 'type', start: 'w1d1', at: 1 }, lessons: {}, cards, days: {} })) })
    await page.reload(); await page.goto(base + '#/'); await click(page, '복습 12개로 몸풀기')
    const twelve = async () => { for (let i = 0; i < 12; i++) { const cue = await page.locator('.cue').textContent(), p = lessons.flatMap(l => l.phrases).find(p => p.ko === cue); await page.locator('input.field').fill(p.en); await page.keyboard.press('Enter'); await click(page, '계속', true) } await page.getByRole('heading', { name: '복습 끝' }).waitFor() }
    await twelve(); await shot(page, 'review-more'); assert.match(await page.locator('.dock .primary').textContent(), /12개 더 하기/); await click(page, '12개 더 하기')
    await twelve(); assert.match(await page.locator('.dock .primary').textContent(), /수업으로 계속/); await page.getByText('급하지 않아요').waitFor()
    // 배운 표현 찾기
    await page.goto(base + '#/review'); assert.equal(await page.locator('.learned li').count(), 30); await click(page, '더 보기'); assert.equal(await page.locator('.learned li').count(), 54)
    await page.getByPlaceholder('뜻이나 표현으로 찾기').fill('latte'); assert.equal(await page.locator('.learned li').count(), 1)
    await ctx.close()
  },
  async 중국어과정() {
    const { page, ctx } = await open({ viewport: { width: 320, height: 640 } })
    // 영어를 조금 배운 뒤 중국어로 바꿔도 서로의 기록이 섞이지 않는다
    await page.goto(base + '#/learn/w1d1'); await finishLesson(page, lessons[0], { until: 2 }); await page.goto(base + '#/')
    await shot(page, 'switch-en'); await click(page, '하루 중국어'); await page.getByRole('heading', { name: '바로 쓰는 중국어' }).waitFor()
    assert.equal(await page.title(), '하루 중국어'); await fits(page, '중국어 첫 화면'); await shot(page, 'zh-welcome')
    await click(page, '처음부터 시작하기'); await finishLesson(page, china[0], { snap: 'zh1' })
    let d = await stored(page)
    assert.ok(d.lessons.z1d1.done); assert.equal(d.lessons.w1d1.step, 2); assert.equal(d.settings.startZh, 'z1d1'); assert.deepEqual(Object.keys(d.cards), ['z1d1p1', 'z1d1p2', 'z1d1p3'])
    // 병음으로 답해도 맞고, 틀린 글자에는 밑줄이 그어진다
    await page.goto(base + '#/learn/z1d2'); await finishLesson(page, china[1], { until: 4 })
    await page.locator('input.field').fill('wo yao zhe ge sha la'); await page.keyboard.press('Enter'); await page.getByText('맞았어요!').waitFor(); await click(page, '계속', true)
    await page.locator('input.field').fill('可以给我一点水吗'); await page.keyboard.press('Enter'); await page.locator('.result u').first().waitFor(); assert.equal(await plain(page.locator('.result u').first()), '面包'); await shot(page, 'zh-marked')
    for (const id of ['z3d4', 'z21d7', 'z44d4', 'z52d7']) { await page.goto(base + '#/learn/' + id); await finishLesson(page, china.find(l => l.id === id), { snap: id }) }
    for (const p of ['', 'course', 'sounds', 'review', 'growth', 'settings', 'placement']) { await page.goto(base + '#/' + p); await page.waitForTimeout(80); await fits(page, 'zh ' + p); await shot(page, 'zh-page-' + p) }
    await page.goto(base + '#/settings'); await click(page, '숨기기'); await page.goto(base + '#/review'); assert.equal(await page.locator('rt').first().isVisible(), false)
    // 새로고침해도 과정이 유지되고, 다른 과정의 주소를 열면 그 과정으로 바뀐다
    await page.reload(); await page.waitForFunction(() => document.title === '하루 중국어')
    await page.goto(base + '#/learn/w1d1'); await page.waitForFunction(() => document.title === '하루 영어'); await page.getByRole('heading', { name: '새 표현' }).waitFor()
    d = await stored(page); assert.equal(d.lessons.w1d1.step, 2); assert.ok(d.lessons.z1d1.done)
    // 화면 크기와 글자 확대
    await page.goto(base + '#/'); await click(page, '하루 중국어'); await page.waitForFunction(() => document.title === '하루 중국어'); await page.locator('h1').waitFor()
    for (const width of [375, 768, 860, 1024, 1920]) { await page.setViewportSize({ width, height: 800 }); for (const p of ['', 'course', 'sounds', 'learn/z1d4']) { await page.goto(base + '#/' + p); await page.waitForTimeout(60); await fits(page, `zh ${p} ${width}`) } }
    await page.goto(base + '#/'); await page.waitForTimeout(80); await shot(page, 'zh-pc')
    await page.setViewportSize({ width: 375, height: 740 }); await page.emulateMedia({ colorScheme: 'dark' }); await page.goto(base + '#/learn/z1d5'); await page.waitForTimeout(80); await shot(page, 'zh-dark')
    await page.addStyleTag({ content: 'html{font-size:200%}' })
    for (const p of ['', 'course', 'sounds', 'learn/z1d4']) { await page.goto(base + '#/' + p); await page.waitForTimeout(60); await fits(page, `zh ${p} 글자 200%`) }
    await page.goto(base + '#/'); await page.waitForTimeout(60); await shot(page, 'zh-200')
    const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetHeight < 48).map(b => b.textContent)); assert.deepEqual(small, [])
    await ctx.close()
  },
  async 일본어과정() {
    const { page, ctx } = await open({ viewport: { width: 320, height: 640 } })
    // 영어를 조금 배운 뒤 일본어로 바꿔도 서로의 기록이 섞이지 않는다
    await page.goto(base + '#/learn/w1d1'); await finishLesson(page, lessons[0], { until: 2 }); await page.goto(base + '#/')
    await shot(page, 'switch-en3'); await click(page, '하루 일본어'); await page.getByRole('heading', { name: '바로 쓰는 일본어' }).waitFor()
    assert.equal(await page.title(), '하루 일본어'); await fits(page, '일본어 첫 화면'); await shot(page, 'ja-welcome')
    await click(page, '처음부터 시작하기'); await finishLesson(page, japan[0], { snap: 'ja1' })
    let d = await stored(page)
    assert.ok(d.lessons.j1d1.done); assert.equal(d.lessons.w1d1.step, 2); assert.equal(d.settings.startJa, 'j1d1'); assert.deepEqual(Object.keys(d.cards), ['j1d1p1', 'j1d1p2', 'j1d1p3'])
    // 로마자로 답해도 맞고, 틀린 글자에는 밑줄이 그어진다
    await page.goto(base + '#/learn/j1d2'); await finishLesson(page, japan[1], { until: 4 })
    await page.locator('input.field').fill('sarada ni shimasu'); await page.keyboard.press('Enter'); await page.getByText('맞았어요!').waitFor(); await click(page, '계속', true)
    await page.locator('input.field').fill('お水をもらえますか'); await page.keyboard.press('Enter'); await page.locator('.result u').first().waitFor(); assert.equal(await plain(page.locator('.result u').first()), 'パン'); await shot(page, 'ja-marked')
    for (const id of ['j3d4', 'j21d7', 'j44d4', 'j52d7']) { await page.goto(base + '#/learn/' + id); await finishLesson(page, japan.find(l => l.id === id), { snap: id }) }
    for (const p of ['', 'course', 'sounds', 'review', 'growth', 'settings', 'placement']) { await page.goto(base + '#/' + p); await page.waitForTimeout(80); await fits(page, 'ja ' + p); await shot(page, 'ja-page-' + p) }
    await page.goto(base + '#/settings'); assert.match(await page.locator('body').textContent(), /VOICEVOX Nemo/)
    await page.goto(base + '#/learn/j1d3'); await page.getByRole('heading', { name: '대화 듣기' }).waitFor(); await click(page, '소리 없이 대본으로 보기'); await page.locator('rt').first().waitFor(); assert.match(await page.locator('rt').first().textContent(), /^[ぁ-ん]+$/)
    await page.goto(base + '#/settings'); await click(page, '로마자'); await page.goto(base + '#/learn/j1d3'); await click(page, '소리 없이 대본으로 보기'); await page.locator('rt').first().waitFor(); assert.match(await page.locator('rt').first().textContent(), /^[a-zāīūēō' -]+$/i); await fits(page, 'ja 로마자'); await shot(page, 'ja-romaji')
    await page.goto(base + '#/settings'); await click(page, '숨기기'); await page.goto(base + '#/learn/j1d3'); await click(page, '소리 없이 대본으로 보기'); await page.locator('.option').first().waitFor(); assert.equal(await page.locator('rt').count(), 0)
    // 새로고침해도 과정이 유지되고, 다른 과정의 주소를 열면 그 과정으로 바뀐다
    await page.reload(); await page.waitForFunction(() => document.title === '하루 일본어')
    await page.goto(base + '#/learn/w1d1'); await page.waitForFunction(() => document.title === '하루 영어'); await page.getByRole('heading', { name: '새 표현' }).waitFor()
    d = await stored(page); assert.equal(d.lessons.w1d1.step, 2); assert.ok(d.lessons.j1d1.done)
    // 화면 크기와 글자 확대
    await page.goto(base + '#/'); await click(page, '하루 일본어'); await page.waitForFunction(() => document.title === '하루 일본어'); await page.locator('h1').waitFor()
    for (const width of [375, 768, 860, 1024, 1920]) { await page.setViewportSize({ width, height: 800 }); for (const p of ['', 'course', 'sounds', 'learn/j1d4']) { await page.goto(base + '#/' + p); await page.waitForTimeout(60); await fits(page, `ja ${p} ${width}`) } }
    await page.goto(base + '#/'); await page.waitForTimeout(80); await shot(page, 'ja-pc')
    await page.setViewportSize({ width: 375, height: 740 }); await page.emulateMedia({ colorScheme: 'dark' }); await page.goto(base + '#/learn/j1d5'); await page.waitForTimeout(80); await shot(page, 'ja-dark')
    await page.addStyleTag({ content: 'html{font-size:200%}' })
    for (const p of ['', 'course', 'sounds', 'learn/j1d4']) { await page.goto(base + '#/' + p); await page.waitForTimeout(60); await fits(page, `ja ${p} 글자 200%`); if (p === 'sounds') { assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.kana')].filter(k => k.scrollWidth > k.clientWidth + 1).map(k => k.textContent)), []); await shot(page, 'ja-sounds-200') } }
    await page.goto(base + '#/'); await page.waitForTimeout(60); assert.ok(await page.evaluate(() => document.querySelector('.switch').lastElementChild.getBoundingClientRect().right <= document.querySelector('.switch').getBoundingClientRect().right + 1)); await shot(page, 'ja-200')
    await page.goto(base + '#/settings'); await click(page, '후리가나'); await page.goto(base + '#/learn/j1d3'); await click(page, '소리 없이 대본으로 보기'); await page.waitForTimeout(60); await page.reload(); await click(page, '소리 없이 대본으로 보기'); await page.locator('rt').first().waitFor(); await shot(page, 'ja-script-dark'); await page.emulateMedia({ colorScheme: 'light' }); await shot(page, 'ja-script')
    const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetHeight < 48).map(b => b.textContent)); assert.deepEqual(small, [])
    await ctx.close()
  },
  async 레벨과정() {
    const { page, ctx } = await open({ viewport: { width: 320, height: 640 } })
    // 처음 온 사람이 초급을 고르면 오늘 화면이 초급 수업으로 바뀐다
    await click(page, '초급·중급·고급에서 고르기'); await page.getByRole('heading', { name: '52주 과정' }).waitFor(); await fits(page, '과정 고르기')
    await click(page, '초급', true); await page.getByRole('heading', { name: '초급 과정' }).waitFor(); await fits(page, '초급 과정'); await shot(page, 'level-course')
    assert.equal(await page.locator('.week').count(), 2)
    const low = lessons.filter(l => l.week === 101 || l.week === 102)
    await page.goto(base + '#/'); await page.getByRole('heading', { name: low[0].title }).waitFor(); await page.getByText('초급 1단계 1일').waitFor(); await shot(page, 'level-today')
    await click(page, '수업 시작하기'); await finishLesson(page, low[0], { snap: 'level' })
    await click(page, '다음 수업 하기'); await page.getByText('초급 1단계 2일').waitFor()
    // 52주로 돌아가면 52주의 첫 수업이 나오고, 초급의 진도는 남는다
    await page.goto(base + '#/course'); await click(page, '52주', true); await page.goto(base + '#/'); await page.getByRole('heading', { name: lessons[0].title }).waitFor()
    let d = await stored(page); assert.ok(d.lessons.w101d1.done); assert.equal(d.settings.tracks, undefined)
    // 레벨을 다 마치면 다음 레벨로 넘어간다
    await page.goto(base + '#/course'); await click(page, '초급', true)
    await page.evaluate(ids => { const d = JSON.parse(localStorage.getItem('haru-doc')); for (const id of ids) d.lessons[id] = { step: 0, done: '2026-12-24', at: 1 }; localStorage.setItem('haru-doc', JSON.stringify(d)) }, low.map(l => l.id))
    await page.goto(base + '#/'); await page.reload(); await page.getByRole('heading', { name: '초급 과정을 모두 마쳤어요' }).waitFor(); await fits(page, '초급 완료'); await shot(page, 'level-done')
    await click(page, '중급 과정으로 넘어가기'); await page.getByText('중급 1단계 1일').waitFor()
    await page.goto(base + '#/settings'); await click(page, '중급 과정 음원 받기'); await page.getByText('중급 과정을 받았습니다').waitFor({ timeout: 30000 })
    // 언어마다 고른 과정이 따로 남고, 고급 수업도 끝까지 된다
    await page.goto(base + '#/'); await click(page, '하루 중국어'); await page.getByRole('heading', { name: '바로 쓰는 중국어' }).waitFor()
    for (const id of ['z101d1', 'z103d4', 'z106d6', 'z106d7']) { await page.goto(base + '#/learn/' + id); await finishLesson(page, china.find(l => l.id === id), { snap: id }) }
    await page.goto(base + '#/learn/j101d1'); await page.waitForFunction(() => document.title === '하루 일본어')
    for (const id of ['j101d1', 'j104d4', 'j105d2', 'j106d7']) { await page.goto(base + '#/learn/' + id); await finishLesson(page, japan.find(l => l.id === id), { snap: id }) }
    await page.goto(base + '#/course'); await click(page, '고급', true); await page.reload(); await page.getByRole('heading', { name: '고급 과정' }).waitFor()
    d = await stored(page); assert.deepEqual(d.settings.tracks, { en: 'mid', ja: 'high' })
    // 수준 찾기 결과에서 레벨 과정을 고를 수 있다
    await page.goto(base + '#/placement'); await click(page, '시작하기'); for (let i = 0; i < 2; i++) { await click(page, '모르겠어요'); await page.waitForTimeout(50) }
    await fits(page, '진단 결과'); await shot(page, 'level-placement'); await click(page, '짧은 초급 과정으로 시작'); await page.getByText('초급 1단계 2일').waitFor()
    for (const width of [375, 768, 860, 1920]) { await page.setViewportSize({ width, height: 800 }); for (const p of ['', 'course']) { await page.goto(base + '#/' + p); await page.waitForTimeout(60); await fits(page, `레벨 ${p} ${width}`) } }
    await shot(page, 'level-pc')
    await page.setViewportSize({ width: 375, height: 740 }); await page.addStyleTag({ content: 'html{font-size:200%}' })
    for (const p of ['', 'course']) { await page.goto(base + '#/' + p); await page.waitForTimeout(60); await fits(page, `레벨 ${p} 글자 200%`); await shot(page, 'level-200' + p) }
    assert.ok(await page.evaluate(() => { const s = document.querySelector('.pick .segment'), r = s.getBoundingClientRect(); return [...s.children].every(b => { const x = b.getBoundingClientRect(); return x.left >= r.left - 1 && x.right <= r.right + 1 && b.scrollWidth <= b.clientWidth + 1 }) }), '과정 고르기 버튼이 넘침')
    await ctx.close()
  },
  async 이전버전과진단과화면() {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }), page = await ctx.newPage(); page.setDefaultTimeout(8000)
    page.on('pageerror', e => errors.push(String(e)))
    await page.goto(base + 'icon.svg')
    await page.evaluate(() => new Promise(r => { const q = indexedDB.open('english-practice', 1); q.onupgradeneeded = () => q.result.createObjectStore('learning'); q.onsuccess = () => { const t = q.result.transaction('learning', 'readwrite'); t.objectStore('learning').put({ day: 3, stage: 0, date: '2026-12-23', seconds: 600, minutes: 10, elapsed: 0, cards: { 'Can I get a latte?': { due: '2026-12-24', streak: 0, missed: false } } }, 'progress'); t.oncomplete = () => { q.result.close(); r() } } }))
    await page.goto(base); await page.getByRole('heading', { name: lessons[3].title }).waitFor(); await click(page, '복습 1개로 몸풀기'); await page.goBack(); await shot(page, 'today-pc')
    await page.goto(base + '#/placement'); await click(page, '시작하기')
    for (let i = 0; i < 2; i++) { await click(page, '모르겠어요'); await page.waitForTimeout(50) }
    await page.getByRole('heading', { name: '1주차부터 시작해 보세요' }).waitFor()
    for (const width of [320, 600, 768, 1024, 1920]) {
      await page.setViewportSize({ width, height: 800 })
      for (const p of ['', 'course', 'review', 'growth', 'settings', 'learn/w1d4', 'placement']) { await page.goto(base + '#/' + p); await page.waitForTimeout(60); await fits(page, `${p} ${width}`) }
    }
    await page.setViewportSize({ width: 375, height: 740 }); await page.emulateMedia({ colorScheme: 'dark' })
    await page.addStyleTag({ content: 'html{font-size:200%}' })
    for (const p of ['', 'course', 'review', 'growth', 'settings', 'learn/w1d4']) { await page.goto(base + '#/' + p); await page.waitForTimeout(60); await fits(page, `${p} 글자 200%`) }
    await page.reload(); for (const p of ['course', 'review', 'learn/w1d4']) { await page.goto(base + '#/' + p); await page.waitForTimeout(100); await shot(page, 'dark-' + p.replace('/', '-')) }
    // 주요 버튼은 48px 이상
    const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetHeight < 48).map(b => b.textContent))
    assert.deepEqual(small, [])
    const [dl] = await Promise.all([page.waitForEvent('download'), (async () => { await page.goto(base + '#/settings'); await click(page, '기록 내보내기') })()])
    const file = JSON.parse(readFileSync(await dl.path(), 'utf8')); assert.equal(file.v, 2); assert.equal(Object.keys(file.lessons).length, 3)
    await ctx.close()
  }
}
const pick = process.argv.slice(2), run = pick.length ? pick.map(n => [n, scenarios[n]]) : Object.entries(scenarios) // 같은 이름을 여러 번 주면 반복 실행
const results = await Promise.allSettled(run.map(([, f]) => f()))
results.forEach((r, i) => console.log(r.status === 'fulfilled' ? '통과' : '실패', run[i][0], r.reason?.stack?.slice(0, 1500) ?? ''))
if (errors.length) console.log('브라우저 오류:', [...new Set(errors)])
await browser.close(); web.close(); api.close(); api.closeAllConnections()
process.exit(errors.length || results.some(r => r.status === 'rejected') ? 1 : 0)
