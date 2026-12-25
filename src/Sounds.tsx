import { useEffect } from 'react'
import { fetchClip, play, unlock } from './audio'
import { cells, charts, combos, sounds as jaSounds } from './content/ja/sounds'
import { sounds as zhSounds } from './content/zh/sounds'
import { romaji } from './kana'
import { course, lang } from './lang'
import { PairList } from './DrillList'
import { go } from './route'
import { Note, Sound } from './ui'

const sounds = lang === 'ja' ? jaSounds : lang === 'zh' ? zhSounds : []
const kata = (s: string) => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 96))
const Cell = ({ c }: { c: string }) => <button type="button" className="kana" aria-label={`${c} ${romaji(c)} 듣기`} onClick={() => void play('f', c)}><b lang="ja">{c}<small>{kata(c)}</small></b><i className="py">{romaji(c)}</i></button>
/** 히라가나와 가타카나 표. 누르면 소리가 난다 */
const Kana = () => <>{charts.map(t => <section key={t.title}><h2>{t.title}</h2><p>{t.about}</p><div className="chart">{t.rows.flatMap((r, y) => [...r].map((c, x) => c === ' ' ? <span key={y + '-' + x} /> : <Cell key={c} c={c} />))}</div></section>)}
  <section><h2><Note text={combos.title} /></h2><p><Note text={combos.about} /></p><div className="chart three">{combos.rows.flat().map(c => <Cell key={c} c={c} />)}</div></section></>

/** 글자와 발음을 처음 익히는 사람을 위한 길잡이. 영어는 소리 구별 연습만 있다. */
export function Sounds() {
  useEffect(() => { (lang === 'ja' ? cells.slice(0, 46) : sounds.slice(0, 3).flatMap(s => s.list.map(x => x[0]))).forEach(t => void fetchClip('f', t).catch(() => {})) }, [])
  return <>{lang === 'ja' ? <><h1>글자와 발음 길잡이</h1><p>글자를 몰라도 수업을 시작할 수 있어요. 한자 위에 읽는 법이 적혀 있고, <a href="#/settings">설정</a>에서 로마자로 바꿀 수도 있습니다. 글자는 수업과 함께 천천히 익히세요.</p></>
    : lang === 'en' ? <><h1>발음 길잡이</h1><p>한국어에 없거나 하나로 들리는 영어 소리를 모았어요. 먼저 귀로 구별되면 발음도 따라 좋아집니다.</p></>
    : <><h1>발음 길잡이</h1><p>처음이라면 성조부터 듣고 따라 해 보세요. 다 외우지 않아도 됩니다. 수업에서 병음과 소리를 계속 만나요.</p></>}
    <div className="sounds" onPointerDown={unlock}><PairList />{lang === 'ja' && <Kana />}{sounds.map(s => <section key={s.title}><h2><Note text={s.title} /></h2><p><Note text={s.about} /></p>
      <ul className="learned">{s.list.map(([zh, py, ko]) => <li key={zh}><Sound voice="f" text={zh} label={zh + ' 듣기'} /><span><b lang={course.html}>{zh} <i className="py">{py}</i></b><small>{ko}</small></span></li>)}</ul></section>)}</div>
    <div className="choices"><button type="button" className="primary" onClick={() => go('/')}>오늘 수업 보러 가기</button></div></>
}
