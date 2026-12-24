import { useEffect } from 'react'
import { fetchClip, unlock } from './audio'
import { sounds } from './content/zh/sounds'
import { go } from './Session'
import { Sound } from './ui'

/** 중국어를 처음 배우는 사람을 위한 발음 길잡이 */
export function Sounds() {
  useEffect(() => { sounds.slice(0, 3).flatMap(s => s.list).forEach(([zh]) => void fetchClip('f', zh).catch(() => {})) }, [])
  return <><h1>발음 길잡이</h1><p>처음이라면 성조부터 듣고 따라 해 보세요. 다 외우지 않아도 됩니다. 수업에서 병음과 소리를 계속 만나요.</p>
    <div className="sounds" onPointerDown={unlock}>{sounds.map(s => <section key={s.title}><h2>{s.title}</h2><p>{s.about}</p>
      <ul className="learned">{s.list.map(([zh, py, ko]) => <li key={zh}><Sound voice="f" text={zh} label={zh + ' 듣기'} /><span><b lang="zh-CN">{zh} <i className="py">{py}</i></b><small>{ko}</small></span></li>)}</ul></section>)}</div>
    <div className="choices"><button type="button" className="primary" onClick={() => go('/')}>오늘 수업 보러 가기</button></div></>
}
