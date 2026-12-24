// 일본어 과정에 필요한 음원 목록을 [파일 이름, 목소리, 문장] 배열로 출력한다. make-audio-ja.py가 쓴다.
// 'texts'를 붙이면 읽기가 필요한 문장을, yomi.txt에 적는 순서대로 출력한다. make-yomi.py가 쓴다.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { clipName, clipsOf, parseWeek, textsOf, weekFiles } from '../src/course.ts'
import { cells, sounds } from '../src/content/ja/sounds.ts'

const dir = join(import.meta.dirname, '../src/content/ja')
const lessons = weekFiles(readdirSync(dir)).flatMap(w => parseWeek(readFileSync(join(dir, `w${w}.txt`), 'utf8'), w, 'ja').lessons)
const jobs = new Map()
const add = (v, t) => jobs.set(clipName(v, t), [v, t])
for (const c of cells) add('f', c)
for (const s of sounds) for (const [t] of s.list) add('f', t)
for (const l of lessons) for (const [v, t] of clipsOf(l)) add(v, t)
process.stdout.write(JSON.stringify(process.argv[2] === 'texts' ? textsOf(lessons) : [...jobs].map(([name, [v, t]]) => [name, v, t])))
