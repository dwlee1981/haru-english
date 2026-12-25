import { useRef, useState } from 'react'
import { fetchClip } from './audio'
import { clipsOf, tracks } from './course'
import { extraClips } from './extra'
import { today, type Yomi } from './doc'
import { lang } from './lang'
import { lessons, notes, pairSets, topics } from './lessons'
import { nextLesson } from './steps'
import { absorb, getDoc, readDoc, resetAll, setSettings, trackLessons, trackNow, useDoc } from './store'
import { sendReset, setPassword, signIn, signOut, signUp, sync, useSync } from './sync'
import { go } from './route'

export function Settings() {
  const doc = useDoc(), { settings } = doc, track = trackNow(doc), level = track === 'year' ? '' : tracks.find(([t]) => t === track)![1] + ' 과정'
  const [note, setNote] = useState(''), [down, setDown] = useState(''), file = useRef<HTMLInputElement>(null)
  function save() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(getDoc(), null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url; a.download = `haru-record-${today()}.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  async function restore(f?: File) {
    if (!f) return
    try {
      const doc = readDoc(JSON.parse(await f.text()))
      if (!doc) throw Error()
      absorb({ ...doc, epoch: getDoc().epoch }); setNote('파일의 기록을 지금 기록과 합쳤습니다.')
    } catch { setNote('이 앱에서 내보낸 기록 파일이 아닙니다.') }
  }
  async function download(near: boolean) {
    const mine = trackLessons(track), from = level ? 0 : Math.max(0, mine.indexOf(nextLesson(getDoc(), mine)!)), part = near ? mine.slice(from, from + 28) : lessons
    const all = new Map([...part.flatMap(clipsOf), ...(near ? [] : extraClips({ notes, topics, pairSets }))].map(c => [c.join('|'), c]))
    let n = 0, bad = 0
    const list = [...all.values()]
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let c = list.pop(); c; c = list.pop()) { await fetchClip(...c).catch(() => { bad++ }); setDown(`${Math.round(100 * ++n / all.size)}%`) }
    }))
    setDown(bad ? `${bad}개를 받지 못했습니다. 연결을 확인하고 다시 눌러 주세요.` : near ? `${level ? level + '을' : '다음 4주치를'} 받았습니다. 인터넷 없이도 학습할 수 있어요.` : '모두 받았습니다. 인터넷 없이도 학습할 수 있어요.')
  }
  return <>
    <h1>설정</h1>
    <Account />
    <section><h2>학습</h2>
      <Pick label="하루 목표" value={settings.goal} options={[[10, '10분'], [20, '20분'], [30, '30분']] as [10 | 20 | 30, string][]} onChange={goal => setSettings({ goal })} />
      <p className="hint">목표를 채우면 알려 드려요. 더 하거나 덜 해도 괜찮고, 하던 자리는 항상 저장됩니다.</p>
      <Pick label="음성 속도" value={settings.slow} options={[[false, '보통'], [true, '천천히']]} onChange={slow => setSettings({ slow })} />
      {lang === 'zh' && <Pick label="병음 표시" value={!settings.noPinyin} options={[[true, '보기'], [false, '숨기기']]} onChange={show => setSettings({ noPinyin: !show })} />}
      {lang === 'ja' && <Pick label="읽기 표시" value={settings.yomi} options={[[undefined, '후리가나'], ['romaji', '로마자'], ['none', '숨기기']] as [Yomi | undefined, string][]} onChange={yomi => setSettings({ yomi })} />}
      <button type="button" onClick={() => go('/placement')}>시작 위치 다시 찾기</button></section>
    <section><h2>기록과 저장</h2>
      <div className="row"><button type="button" onClick={() => download(true)}>{level || '다음 4주'} 음원 받기</button><button type="button" onClick={() => download(false)}>전체 받기 (약 {{ en: 81, zh: 102, ja: 99 }[lang]}MB)</button></div>
      <p className="hint" role="status">{down || '미리 받아 두면 인터넷 없이도 듣고 데이터를 아낄 수 있어요. 한 번 들은 소리는 저절로 저장됩니다.'}</p>
      <div className="row"><button type="button" onClick={save}>기록 내보내기</button><button type="button" onClick={() => file.current?.click()}>기록 불러오기</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={e => { void restore(e.target.files?.[0]); e.target.value = '' }} /></div>
      <p className="hint">기록 파일에는 영어, 중국어, 일본어 기록이 함께 들어갑니다. 직접 쓴 답변과 음성은 저장하거나 전송하지 않으므로 들어 있지 않습니다.</p>
      <button type="button" className="danger" onClick={() => { if (confirm('영어, 중국어, 일본어 학습 기록을 모두 지울까요? 계정에 연결했다면 다른 기기의 기록도 함께 지워지며 되돌릴 수 없습니다.')) { resetAll(); void sync(); setNote('기록을 초기화했습니다.') } }}>전체 초기화</button>
      <p role="status">{note}</p></section>
    {lang === 'ja' && <p className="hint">일본어 음성: VOICEVOX Nemo</p>}
  </>
}
export function Pick<T>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="pick"><span>{label}</span><div className="segment" role="group" aria-label={label}>{options.map(([v, t]) => <button type="button" key={t} aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div></div>
}

function Account() {
  const s = useSync()
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in'), [email, setEmail] = useState(''), [password, setPass] = useState('')
  const [busy, setBusy] = useState(false), [note, setNote] = useState('')
  if (s.phase === 'off') return null
  async function run(task: () => Promise<string | void>) {
    setBusy(true); setNote('')
    try { setNote(await task() ?? '') } catch (e) { setNote((e as Error).message) } finally { setBusy(false) }
  }
  if (s.phase === 'recover') return <section><h2>새 비밀번호 정하기</h2><form onSubmit={e => { e.preventDefault(); void run(async () => { await setPassword(password); setPass('') }) }}>
    <label>새 비밀번호<input className="field" type="password" minLength={8} required autoComplete="new-password" value={password} onChange={e => setPass(e.target.value)} /></label><button className="primary" disabled={busy}>저장</button><p role="status">{note}</p></form></section>
  if (s.email && s.phase !== 'out') return <section><h2>기기 간 이어하기</h2>
    <p><b>{s.email}</b></p><p role="status">{s.phase === 'busy' ? '맞추는 중…' : s.phase === 'ok' ? '저장됨. 다른 기기에서 로그인하면 바로 이어집니다.' : s.phase === 'offline' ? '연결되지 않았습니다. 이 기기에 저장해 두고 연결되면 자동으로 맞춥니다.' : '맞추지 못했습니다. 이 기기의 기록은 안전합니다. ' + (s.note ?? '')}</p>
    <div className="row"><button type="button" disabled={s.phase === 'busy'} onClick={() => void sync()}>지금 맞추기</button>
      <button type="button" disabled={busy} onClick={() => run(async () => {
        if (!await signOut() && confirm('아직 계정에 저장하지 못한 기록이 있습니다. 로그아웃하면 이 기기에서 지워집니다. 계속할까요?')) await signOut(true)
      })}>로그아웃</button></div>
    <p className="hint">로그아웃하면 이 기기의 기록은 지워지고 계정에는 남습니다.</p></section>
  return <section><h2>기기 간 이어하기</h2>
    <p>로그인하면 휴대폰과 PC의 기록이 자동으로 합쳐집니다. 로그인하지 않아도 이 기기에서 모두 쓸 수 있어요.</p>
    <form onSubmit={e => {
      e.preventDefault()
      void run(async () => {
        if (mode === 'reset') { await sendReset(email); return '비밀번호를 바꿀 수 있는 메일을 보냈습니다.' }
        if (mode === 'in') await signIn(email, password)
        else if (!await signUp(email, password)) { setMode('in'); return '확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인해 주세요.' }
        setPass('')
      })
    }}>
      <label>이메일<input className="field" type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} /></label>
      {mode !== 'reset' && <label>비밀번호<input className="field" type="password" required minLength={mode === 'up' ? 8 : undefined} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={e => setPass(e.target.value)} /></label>}
      <button className="primary" disabled={busy}>{busy ? '잠시만요…' : mode === 'in' ? '로그인' : mode === 'up' ? '계정 만들기' : '재설정 메일 받기'}</button>
      <p role="status">{note}</p>
      <p className="links">{mode !== 'in' && <button type="button" className="ghost" onClick={() => setMode('in')}>로그인</button>}{mode !== 'up' && <button type="button" className="ghost" onClick={() => setMode('up')}>계정 만들기</button>}{mode !== 'reset' && <button type="button" className="ghost" onClick={() => setMode('reset')}>비밀번호를 잊었어요</button>}</p>
    </form></section>
}
