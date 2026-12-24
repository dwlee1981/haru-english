import pinyin from './pinyin.txt?raw'
const files = import.meta.glob<string>('./w*.txt', { eager: true, query: '?raw', import: 'default' })
export default { files, outline: undefined, pinyin }
