// 중국어 과정에 필요한 음원 목록을 [파일 이름, 목소리, 문장] 배열로 출력한다. make-audio-zh.py가 쓴다.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { clipName, clipsOf, parseWeek } from '../src/course.ts'
import { sounds } from '../src/content/zh/sounds.ts'

const dir = join(import.meta.dirname, '../src/content/zh')
const jobs = new Map()
const add = (v, t) => jobs.set(clipName(v, t), [v, t])
for (const s of sounds) for (const [t] of s.list) add('f', t)
for (let w = 1; w <= 52; w++) for (const l of parseWeek(readFileSync(join(dir, `w${w}.txt`), 'utf8'), w, 'zh').lessons) for (const [v, t] of clipsOf(l)) add(v, t)
process.stdout.write(JSON.stringify([...jobs].map(([name, [v, t]]) => [name, v, t])))
