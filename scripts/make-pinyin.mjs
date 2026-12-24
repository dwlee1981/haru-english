// 중국어 과정의 병음 생성. 사용: npm run pinyin  (중국어 수업을 고친 뒤 실행)
// 결과는 src/content/zh/pinyin.txt에 저장하므로 앱 실행이나 배포에는 pinyin-pro가 필요 없다.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { hanOf, parseWeek, textsOf, weekFiles } from '../src/course.ts'

const root = join(import.meta.dirname, '..'), dir = join(root, 'src/content/zh')
const req = createRequire(join(process.env.PINYIN_DIR ?? root, 'package.json'))
const { pinyin } = req('pinyin-pro')

// 자동 변환이 자주 틀리는 다음자를 문맥으로 바로잡는다. [찾을 말, 글자 위치, 읽기]
const fix = [
  [/只/g, 0, 'zhǐ'], [/[一两几三四五六]只(?![有能要])/g, 1, 'zhī'],
  [/子/g, 0, 'zi'], [/电子/g, 1, 'zǐ'], [/意思/g, 1, 'si'], [/是/g, 0, 'shì'], [/嗯/g, 0, 'ǹg'],
  [/有空|没空/g, 1, 'kòng'], [/空位/g, 0, 'kòng'], [/个/g, 0, 'ge'], [/个人(?=觉得|来说)|个性|个别|各个/g, 0, 'gè'],
  [/值得|赚得/g, 1, 'de'], [/谁/g, 0, 'shéi'], [/倒/g, 0, 'dào'], [/倒下|倒闭|摔倒/g, 0, 'dǎo'],
  [/懒觉|睡觉/g, 1, 'jiào'], [/下头/g, 1, 'tóu'], [/当天|当成/g, 0, 'dàng'], [/弄/g, 0, 'nòng'], [/调查/g, 0, 'diào'],
  [/还给/g, 0, 'huán'], [/家具/g, 0, 'jiā'], [/重要/g, 0, 'zhòng'], [/银行/g, 1, 'háng'], [/以为|认为/g, 1, 'wéi'],
  [/粘/g, 0, 'zhān'], [/文件夹/g, 2, 'jiā'], [/什么/g, 0, 'shén'], [/应该/g, 0, 'yīng'], [/酒吧/g, 1, 'bā'], [/销量/g, 1, 'liàng'],
  [/教(?![室授堂练育])/g, 0, 'jiāo'], [/得/g, 0, 'de'], [/(?<=[我你您他她们还就只先])得(?!到)/g, 0, 'děi'], [/^得/g, 0, 'děi'], [/前得回|卡得另/g, 1, 'děi'], [/五行吗/g, 1, 'xíng'], [/得到|应得/g, 0, 'dé'], [/应得/g, 0, 'yīng'], [/应得/g, 1, 'dé'],
  [/倒霉/g, 0, 'dǎo'], [/切一下/g, 0, 'qiē'], [/教训/g, 0, 'jiào'], [/因为/g, 1, 'wèi'], [/时候还(?=。)/g, 2, 'huán'], [/伞把/g, 1, 'bà'], [/还有空的/g, 2, 'kōng'],
  [/会计时/g, 0, 'huì'], [/不着/g, 1, 'zháo'], [/带着/g, 1, 'zhe'], [/没收/g, 0, 'méi'], [/了/g, 0, 'le'], [/不了/g, 1, 'liǎo'], [/了解(?!决)/g, 0, 'liǎo'], [/间/g, 0, 'jiān'],
  [/空房/g, 0, 'kōng'], [/空闲/g, 0, 'kòng'], [/晚上|早上|路上/g, 1, 'shang'], [/天假/g, 1, 'jià'], [/数钱/g, 0, 'shǔ'], [/朴这个姓/g, 0, 'piáo'],
  [/(?<![本当场土外工天])地(?![方点址铁图毯板区下面球道])/g, 0, 'de'], [/儿/g, 0, 'r'], [/儿子|儿童/g, 0, 'ér'], [/[女婴幼]儿/g, 1, 'ér'], [/提供/g, 1, 'gōng'], [/不好意思/g, 3, 'si']
]
// 둘째 글자를 가볍게 읽는 낱말과 겹친 동사
const light = /谢谢|妹妹|朋友|先生|东西|学生(?!活)|名字|时候|告诉|喜欢|明白(?!天)|清楚|舒服|麻烦|关系|衣服|商量|事情(?!况)|地方|消息|干净|窗户|客气|护士|故事|生意(?!见)|主意(?!见)|合同|厉害|困难|收拾|笑话|学问(?!题)|看看|试试|想想|说说|听听|问问(?!题)|聊聊|谈谈/g
const plain = s => s.normalize('NFD').replace(/[\u0304\u0301\u030c\u0300]/g, '').normalize('NFC')
const tone = s => { const m = s.normalize('NFD').match(/[\u0304\u0301\u030c\u0300]/); return m ? ' \u0304\u0301\u030c\u0300'.indexOf(m[0]) : 0 }
const digit = /[零一二三四五六七八九]/

export function read(text) {
  const han = hanOf(text), out = pinyin(text, { type: 'array', toneSandhi: false, nonZh: 'removed' })
  if (han.length !== out.length) throw Error('글자 수가 다릅니다: ' + text)
  const at = [...text].map((c, i) => [c, i]).filter(([c]) => hanOf(c).length).map(([, i]) => i)
  const pos = new Map(at.map((i, k) => [i, k]))
  for (const [re, offset, value] of fix) for (const m of text.matchAll(re)) {
    // 규칙이 여러 글자를 가리키면 첫 글자부터 센다
    const k = pos.get(m.index + offset); if (k !== undefined) out[k] = value
  }
  for (const m of text.matchAll(light)) { const k = pos.get(m.index + 1); out[k] = plain(out[k]) }
  at.forEach((i, k) => {
    const c = text[i], p = text[i - 1] ?? '', n = text[i + 1] ?? '', nn = text[i + 2] ?? ''
    const next = pos.has(i + 1) ? out[k + 1] : ''
    const four = tone(next) === 4 || n === '个'
    if (c === '一') {
      const alone = !next || /[第十初零期唯统之]/.test(p) || /[百千万]/.test(p) && (n === '十' || p === '万') || /[月号日楼]/.test(n) && !/大$/.test(p) || digit.test(n) && digit.test(nn + p)
      out[k] = p === n && p ? 'yi' : alone ? 'yī'
        : four ? 'yí' : 'yì'
    }
    if (c === '不') out[k] = p === n && p || (p === '差' && n === '多') ? 'bu' : four ? 'bú' : 'bù'
  })
  return out.join(' ')
}

const lessons = weekFiles(readdirSync(dir)).map(w => parseWeek(readFileSync(join(dir, `w${w}.txt`), 'utf8'), w, 'zh')).flatMap(w => w.lessons)
const texts = textsOf(lessons)
writeFileSync(join(dir, 'pinyin.txt'), texts.map(read).join('\n') + '\n')
console.log(`${texts.length}개 문장의 병음을 저장했습니다`)
