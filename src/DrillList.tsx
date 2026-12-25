import { unlock } from './audio'
import { levels, type Level } from './extra'
import { notes, pairSets, topics } from './lessons'
import { heardLines, isDone, lastLesson, levelNow, nextNote, nextPair, nextTopic, progressOf, weakCards } from './practice'
import { go } from './route'
import { useDoc } from './store'
import { guide } from './Today'
import { Icon, Note } from './ui'

/** 연습 모음. 지금 할 만한 것을 바로 열 수 있게 하고, 목록은 따로 둔다. */
export function Practice() {
  const doc = useDoc(), [n, w, s] = progressOf(doc)
  const note = nextNote(doc), topic = nextTopic(doc), pair = nextPair(doc), last = lastLesson(doc), weak = weakCards(doc).length, lines = heardLines(doc).length
  const open = (path: string) => () => { unlock(); go(path) }
  return <><h1>연습</h1><p>수업을 더 단단하게 만드는 짧은 연습이에요. 하고 싶은 것만 골라도 됩니다.</p>
    <div className="cards">
      <Card title="문형 노트" about="말의 뼈대를 익혀요. 한국어와 달라 헷갈리는 점을 짚고 바로 써 봅니다." count={n} list="/notes" start={note && open('/note/' + note.id)} next={note?.title} />
      <Card title="주제별 단어" about="단어를 소리와 예문으로 익혀요. 배운 단어는 복습에 자동으로 들어갑니다." count={w} list="/words" start={topic && open('/word/' + topic.id)} next={topic?.title} />
      <Card title="소리 구별" about="비슷해서 놓치기 쉬운 두 소리를 여러 목소리로 듣고 고릅니다." count={s} list="/sounds" listName={guide} start={pair && open('/pair/' + pair.id)} next={pair?.title} />
      <Card title="받아쓰기" about="배운 문장을 듣고 그대로 적어요. 들리지 않던 작은 말이 드러납니다." start={lines >= 6 ? open('/dictation') : undefined} lock="표현을 3개 배우면 열려요." />
      <Card title="따라 말하기" about="마친 수업의 대화를 한 문장씩 따라 하고, 내 목소리를 녹음해 비교해요." start={last && open('/shadow/' + last.id)} next={last?.title} lock="수업을 하나 마치면 열려요." />
      <Card title="약한 표현" about="틀렸거나 아직 낯선 표현만 모아 다시 떠올려요. 복습 날짜는 바뀌지 않습니다." start={weak ? open('/weak') : undefined} next={weak ? `${weak}개` : undefined} lock="지금은 약한 표현이 없어요." />
    </div></>
}
function Card({ title, about, count, list, listName = '전체 보기', start, next, lock }: { title: string; about: string; count?: { done: number; all: number }; list?: string; listName?: string; start?: () => void; next?: string; lock?: string }) {
  return <section><h2>{title}{count && <small> {count.done}/{count.all}</small>}</h2><p>{about}</p>
    {!start && <p className="hint">{lock ?? '모두 마쳤어요. 전체 보기에서 다시 할 수 있어요.'}</p>}
    <div className="row">{start && <button type="button" className="primary" aria-label={title + ' 시작'} onClick={start}>시작</button>}{list && <a className="button" href={'#' + list} aria-label={title + ' ' + listName}>{listName}</a>}</div>
    {start && next && <p className="hint">다음: <Note text={next} /></p>}</section>
}

/** 난도별 목록. 지금 난도를 펼쳐 둔다. */
function Shelf({ title, about, path, items }: { title: string; about: string; path: string; items: { id: string; level: Level; title: string; sub: string }[] }) {
  const doc = useDoc(), now = levelNow(doc)
  return <><p className="links"><a className="button ghost" href="#/drills">연습으로 돌아가기</a></p><h1>{title}</h1><p>{about}</p>
    <div className="course">{levels.map((level, i) => { const list = items.filter(x => x.level === level); return <details key={level} open={level === now} className="week" data-hue={i}><summary><b>{level}</b><em>{list.filter(x => isDone(doc, x.id)).length}/{list.length}</em></summary>
      <ol>{list.map((x, k) => <li key={x.id}><a href={'#' + path + x.id} onClick={unlock}><i>{isDone(doc, x.id) ? <Icon name="check" /> : k + 1}</i><span>{x.title}<small className="under"><Note text={x.sub} /></small></span>{isDone(doc, x.id) && <span className="sr">완료</span>}</a></li>)}</ol></details> })}</div></>
}
export const Notes = () => <Shelf title="문형 노트" about="처음이면 위에서부터, 헷갈리는 것이 있으면 바로 골라 보세요." path="/note/" items={notes.map(n => ({ ...n, sub: n.pattern }))} />
export const Words = () => <Shelf title="주제별 단어" about="한 주제에 단어 10개예요. 듣고, 뜻을 고르고, 다음 날부터 복습에서 다시 만나요." path="/word/" items={topics.map(t => ({ ...t, sub: t.words.slice(0, 4).map(w => w.ko).join(', ') + ' 등' }))} />
export const PairList = () => {
  const doc = useDoc()
  return <section><h2>소리 구별 연습</h2><p>두 소리 가운데 들린 것을 골라요. 10개 중 8개를 맞히면 완료로 표시됩니다.</p>
    <ol className="plain-list">{pairSets.map((s, i) => <li key={s.id}><a href={'#/pair/' + s.id} onClick={unlock}><i>{isDone(doc, s.id) ? <Icon name="check" /> : i + 1}</i><span><Note text={s.title} /></span>{isDone(doc, s.id) && <span className="sr">완료</span>}</a></li>)}</ol></section>
}
