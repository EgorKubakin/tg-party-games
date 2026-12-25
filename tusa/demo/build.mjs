import { readFileSync as read, writeFileSync } from 'node:fs'
import { build } from 'esbuild'
const js = (
  await build({
    entryPoints: ['app.ts'],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    write: false,
  })
).outputFiles[0].text
const data = (f) => read(f, 'utf8')
let css = '',
  licenses = ''
for (const name of ['nunito', 'unbounded']) {
  const dir = 'node_modules/@fontsource-variable/' + name
  for (const subset of ['cyrillic', 'latin']) {
    const b64 = read(dir + '/files/' + name + '-' + subset + '-wght-normal.woff2').toString('base64')
    css +=
      '@font-face{font-family:' +
      name +
      ';font-weight:200 ' +
      (name === 'nunito' ? 1000 : 900) +
      ';src:url(data:font/woff2;base64,' +
      b64 +
      ') format("woff2");unicode-range:' +
      (subset === 'latin' ? 'U+0000-03FF,U+2000-2BFF' : 'U+0400-052F,U+2116') +
      '}'
  }
  licenses += name + '\n' + data(dir + '/LICENSE') + '\n'
}
const output = data('index.html')
  .replace('/*STYLE*/', () => css + data('style.css'))
  .replace('/*JS*/', () => js)
writeFileSync('Tusa.html', output + '\n<!--\n' + licenses + '\n-->')
