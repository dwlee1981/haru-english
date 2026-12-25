import notes from './notes.txt?raw'
import pairs from './pairs.txt?raw'
import words from './words.txt?raw'
import outline from './year.json'
const files = import.meta.glob<string>('./w[0-9]*.txt', { eager: true, query: '?raw', import: 'default' })
export default { files, outline: outline as string[][], pinyin: '', extra: { notes, words, pairs } }
