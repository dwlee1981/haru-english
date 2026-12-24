import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  plugins: [{
    name: 'service-worker',
    generateBundle(_, bundle) {
      const shell = ['icon.svg', 'icon-192.png', 'manifest.webmanifest']
      const files = Object.keys(bundle).filter(n => !n.endsWith('.html'))
      const hash = createHash('sha256')
      for (const n of Object.keys(bundle).sort()) { const b = bundle[n]; hash.update(n).update(b.type === 'chunk' ? b.code : b.source) }
      for (const n of shell) hash.update(readFileSync('public/' + n))
      const audio = readdirSync('public/audio')
      this.emitFile({
        type: 'asset', fileName: 'sw.js',
        source: readFileSync('src/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12))
          .replace('__SHELL__', JSON.stringify(['./', ...shell, ...files])).replace('__AUDIO__', JSON.stringify(audio))
      })
    }
  }]
})
