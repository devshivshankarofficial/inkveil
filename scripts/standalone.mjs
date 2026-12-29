import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { sep } from 'node:path'

// Only package the known application artifacts, never arbitrary workspace files.
const read = (path) => readFileSync('dist' + path)
const files = {}
function attach(path) {
  files[path] = deflateSync(read(path), { level: 9 }).toString('base64')
}
for (const path of ['/flight-itinerary.pdf', '/rail-ticket.pdf', '/inkveil.svg']) attach(path)
for (const name of readdirSync('dist/vendor', { recursive: true, withFileTypes: true })) {
  if (name.isFile())
    attach(('/' + name.parentPath.slice('dist/'.length) + '/' + name.name).split(sep).join('/'))
}
for (const file of readdirSync('dist/assets')) {
  if (/\.(mjs|wasm)$/.test(file)) attach('/assets/' + file)
}

const index = read('/index.html').toString()
const entry = index.match(/<script[^>]+src="([^"]+)"[^>]*><\/script>/)
const style = index.match(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/)
if (!entry || !style) throw Error('Expected one application script and stylesheet')
const js = read(entry[1])
  .toString()
  .replace(/<\/script/gi, '<\\/script')
const css = read(style[1])
  .toString()
  .replace(
    /url\((\/assets\/[^)]+\.woff2)\)/g,
    (_, path) => 'url(data:font/woff2;base64,' + read(path).toString('base64') + ')',
  )
const digest = createHash('sha256').update(js).digest('base64')
const policy =
  "default-src 'none'; script-src 'sha256-" +
  digest +
  "' blob: 'wasm-unsafe-eval'; worker-src blob:; connect-src blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; form-action 'none'; base-uri 'none'; object-src 'none'"
const html = index
  .replace(
    /<meta http-equiv="Content-Security-Policy"[^>]+>/,
    '<meta http-equiv="Content-Security-Policy" content="' + policy + '">',
  )
  .replace('/inkveil.svg', 'data:image/svg+xml;base64,' + read('/inkveil.svg').toString('base64'))
  .replace(style[0], () => '<style>' + css + '</style>')
  .replace(entry[0], '')
  .replace(
    '</body>',
    () =>
      '<script type="application/json" id="inkveil-resources">' +
      JSON.stringify(files) +
      '</script>\n<script type="module">' +
      js +
      '</script>\n</body>',
  )
mkdirSync('release', { recursive: true })
writeFileSync('release/Inkveil.html', html)
console.log('Wrote release/Inkveil.html (' + (Buffer.byteLength(html) / 1e6).toFixed(1) + ' MB)')
