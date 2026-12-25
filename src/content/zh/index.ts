import notes from './notes.txt?raw'
import pairs from './pairs.txt?raw'
import words from './words.txt?raw'
import pinyin from './pinyin.txt?raw'
const files = import.meta.glob<string>('./w[0-9]*.txt', { eager: true, query: '?raw', import: 'default' })
export default { files, outline: undefined, pinyin, extra: { notes, words, pairs } }
