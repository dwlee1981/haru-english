import outline from './year.json'
const files = import.meta.glob<string>('./w*.txt', { eager: true, query: '?raw', import: 'default' })
export default { files, outline: outline as string[][], pinyin: '' }
