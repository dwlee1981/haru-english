// 앱과 수업에 실제로 쓰인 글자만 담아 글꼴을 작게 만든다. 문구나 수업을 고친 뒤 실행: node scripts/make-fonts.mjs
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import subsetFont from 'subset-font'

const files = ['index.html', 'src/content/year.json', ...readdirSync('src').filter(f => /\.tsx?$/.test(f)).map(f => 'src/' + f), ...['src/content', 'src/content/zh', 'src/content/ja'].flatMap(d => readdirSync(d).filter(f => /\.(txt|ts)$/.test(f)).map(f => d + '/' + f))]
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')
const chars = [...new Set(files.map(f => readFileSync(f, 'utf8')).join('') + ascii + '·…‘’“”–—~×')].filter(c => c >= ' ' && !/[\u3005\u3007\u3040-\u30ff\u4e00-\u9fff]/.test(c)).sort().join('') // 한자와 가나는 기기의 글꼴로 보인다
const cache = join(tmpdir(), 'haru-fonts'); mkdirSync(cache, { recursive: true })
for (const [name, path, { only = chars, ...options }] of [
  ['jua', 'jua/Jua-Regular.ttf', {}], ['gowundodum', 'gowundodum/GowunDodum-Regular.ttf', {}], ['nunito', 'nunito/Nunito%5Bwght%5D.ttf', { variationAxes: { wght: { min: 500, max: 900 } } }],
  ['pinyin', 'mplusrounded1c/MPLUSRounded1c-Medium.ttf', { only: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ '·-āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüĀÁǍÀĒÉĚÈŌÓǑÒ" }] // 병음과 로마자 전용
]) {
  const local = join(cache, name + '.ttf')
  if (!existsSync(local)) { const r = await fetch('https://raw.githubusercontent.com/google/fonts/main/ofl/' + path); if (!r.ok) throw Error(name + ' ' + r.status); writeFileSync(local, Buffer.from(await r.arrayBuffer())) }
  const out = await subsetFont(readFileSync(local), only, { targetFormat: 'woff2', ...options })
  writeFileSync(`src/fonts/${name}.woff2`, out); console.log(name, Math.round(out.length / 1024) + 'KB')
}
writeFileSync('src/fonts/chars.txt', chars)
console.log([...chars].length + '자')
