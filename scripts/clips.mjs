// 과정에 필요한 음원 목록을 [파일 이름, 목소리, 문장] 배열로 출력한다. 음원 생성 도구가 함께 쓴다.
// 사용: node scripts/clips.mjs en|zh|ja [texts]   texts를 붙이면 읽기가 필요한 문장을 pinyin.txt·yomi.txt에 적는 순서대로 출력한다.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { clipName, clipsOf, parseWeek, textsOf, weekFiles } from '../src/course.ts'
import { extraClips, extraTexts, parseExtra } from '../src/extra.ts'
import { cells, sounds as jaSounds } from '../src/content/ja/sounds.ts'
import { sounds as zhSounds } from '../src/content/zh/sounds.ts'

export function source(lang) {
  const dir = join(import.meta.dirname, '../src/content', lang === 'en' ? '' : lang), read = n => readFileSync(join(dir, n + '.txt'), 'utf8')
  const lessons = weekFiles(readdirSync(dir)).flatMap(w => parseWeek(read('w' + w), w, lang).lessons)
  const extra = parseExtra({ notes: read('notes'), words: read('words'), pairs: read('pairs') }, lang)
  const guide = lang === 'en' ? [] : [...(lang === 'ja' ? cells : []), ...(lang === 'ja' ? jaSounds : zhSounds).flatMap(s => s.list.map(x => x[0]))]
  const clips = new Map([...guide.map(t => ['f', t]), ...lessons.flatMap(clipsOf), ...extraClips(extra)].map(([v, t]) => [clipName(v, t), [v, t]]))
  return { dir, lessons, extra, clips, texts: textsOf(lessons, extraTexts(extra)) }
}
if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const { clips, texts } = source(process.argv[2])
  process.stdout.write(JSON.stringify(process.argv[3] === 'texts' ? texts : [...clips].map(([name, [v, t]]) => [name, v, t])))
}
