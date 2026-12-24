// 수업 음원 생성. 사용: npm run audio  (이미 있는 파일은 건너뛴다)
// 음성 모델 Kokoro-82M은 Apache-2.0. 최초 1회 모델을 내려받는다. 앱 실행이나 배포에는 필요 없다.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { parseWeek, clipsOf, clipName } from '../src/course.ts'

const root = join(import.meta.dirname, '..'), out = join(root, 'public/audio')
const [shard, shards] = (process.argv[2] ?? '0/1').split('/').map(Number)
const jobs = new Map()
for (const f of readdirSync(join(root, 'src/content')).filter(f => /^w\d+\.txt$/.test(f)))
  for (const l of parseWeek(readFileSync(join(root, 'src/content', f), 'utf8'), Number(f.match(/\d+/)[0])).lessons)
    for (const [v, t] of clipsOf(l)) jobs.set(clipName(v, t), [v, t])
const todo = [...jobs].filter(([name], i) => i % shards === shard && !existsSync(join(out, name + '.mp3')))
console.log(`전체 ${jobs.size}개, 이번 작업 ${todo.length}개`)
if (todo.length) {
  const req = createRequire(join(process.env.TTS_DIR ?? root, 'package.json'))
  const load = n => import(pathToFileURL(req.resolve(n)).href)
  const { KokoroTTS } = await load('kokoro-js')
  // require 해석은 브라우저용 iife 파일을 고르므로 ESM 파일을 직접 연다
  const { Mp3Encoder } = await import(pathToFileURL(join(dirname(req.resolve('@breezystack/lamejs')), 'lamejs.js')).href)
  // 여러 묶음을 함께 돌릴 때 스레드끼리 다투지 않게 묶음마다 스레드 수를 제한한다
  const { StyleTextToSpeech2Model, AutoTokenizer } = createRequire(req.resolve('kokoro-js'))('@huggingface/transformers')
  const id = 'onnx-community/Kokoro-82M-v1.0-ONNX', threads = Math.max(1, Math.floor(availableParallelism() * 0.75 / shards))
  const tts = new KokoroTTS(await StyleTextToSpeech2Model.from_pretrained(id, { dtype: 'fp32', device: 'cpu', session_options: { intraOpNumThreads: threads, interOpNumThreads: 1 } }), await AutoTokenizer.from_pretrained(id))
  mkdirSync(out, { recursive: true })
  for (const [name, [voice, text]] of todo) {
    const { audio, sampling_rate } = await tts.generate(text, { voice: voice === 'f' ? 'af_heart' : 'am_michael', speed: 0.92 })
    let peak = 0
    for (const x of audio) peak = Math.max(peak, Math.abs(x))
    // 앞뒤 무음을 줄이고 음량을 맞춘다
    let a = 0, b = audio.length - 1
    while (a < b && Math.abs(audio[a]) < 0.01) a++
    while (b > a && Math.abs(audio[b]) < 0.01) b--
    a = Math.max(0, a - sampling_rate * 0.06 | 0); b = Math.min(audio.length, b + sampling_rate * 0.18 | 0)
    const pcm = new Int16Array(b - a)
    for (let i = a; i < b; i++) pcm[i - a] = audio[i] / peak * 0.85 * 32767
    const enc = new Mp3Encoder(1, sampling_rate, 48), parts = []
    for (let i = 0; i < pcm.length; i += 1152) parts.push(Buffer.from(enc.encodeBuffer(pcm.subarray(i, i + 1152))))
    parts.push(Buffer.from(enc.flush()))
    writeFileSync(join(out, name + '.tmp'), Buffer.concat(parts))
    renameSync(join(out, name + '.tmp'), join(out, name + '.mp3'))
  }
}
console.log('완료')
