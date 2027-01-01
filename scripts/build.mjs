import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { lines } from '../src/audio/Dialogue.js'
const read = (path) => readFileSync(path, 'utf8')
const voices = Object.fromEntries(lines.flat().map(([name]) => [
  name, readFileSync('src/audio/voices/' + name + '.mp3').toString('base64'),
]))
const {
  outputFiles: [js],
} = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  define: { BENGALI_VOICES: JSON.stringify(voices) },
  write: false,
  legalComments: 'inline',
  minify: true,
  format: 'iife',
  target: 'es2022',
  plugins: [
    {
      name: 'three',
      setup(b) {
        // Use matrix attributes for every instance batch. Uniform arrays bake
        // each batch's size into its shader, causing new compilation stalls as
        // streets enter view. Attributes share programs across batch sizes and
        // also stay within WebGL2's 16 KiB uniform-block limit.
        b.onLoad({ filter: /three[.]webgpu[.]js$/ }, ({ path }) => {
          const source = read(path), cutoff = 'if ( count <= 1000 )'
          if (!source.includes(cutoff)) throw new Error('Three instancing setup changed; review the matrix attribute transform')
          return { contents: source.replace(cutoff, 'if ( false )') }
        })
        b.onResolve({ filter: /^three$/ }, () => ({
          path: fileURLToPath(import.meta.resolve('three/webgpu')),
        }))
      },
    },
  ],
})
let css = read('src/ui/game.css')
for (const [name, font, weight, style] of [
  ['Bangla', 'noto-sans-bengali', 700, 'normal'],
  ['Display', 'orbitron', 900, 'normal'],
  ['Cond', 'barlow-condensed', 800, 'italic'],
  ['Body', 'barlow', 600, 'normal'],
  ['Body', 'barlow', 800, 'normal'],
]) {
  const url =
    'node_modules/@fontsource/' + font + '/files/' + font + (name==='Bangla'?'-bengali-':'-latin-') + weight + '-' + style + '.woff2'
  css +=
    '@font-face{font-family:' +
    name +
    ';font-weight:' +
    weight +
    ';font-style:' +
    style +
    ';src:url(data:font/woff2;base64,' +
    readFileSync(url).toString('base64') +
    ')}'
}
const licenses = ['three','@fontsource/noto-sans-bengali', '@fontsource/barlow', '@fontsource/barlow-condensed', '@fontsource/orbitron']
  .map((n) => read('node_modules/' + n + '/LICENSE'))
  .concat(read('src/audio/voices/CREDITS.txt'))
  .join('\n')
const html =
  read('index.html')
    .replace('<!--styles-->', () => '<style>' + css + '</style>')
    .replace(
      /<script id="launch">[\s\S]*?<\/script>/,
      () => '<script>' + js.text.replaceAll('</script', '<\\/script') + '</script>',
    ) +
  '\n<!--' +
  licenses +
  '-->'
mkdirSync('dist', { recursive: true })
writeFileSync('dist/PAGLA-DRIVER.html', html)
console.log('Built dist/PAGLA-DRIVER.html', Math.round(html.length / 1024), 'KiB')
