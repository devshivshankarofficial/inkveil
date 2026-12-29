// Keep the OCR worker, model and PDF resources on the same origin, including during development.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const output = 'public/vendor/'
mkdirSync(output, { recursive: true })
for (const folder of ['cmaps', 'iccs', 'standard_fonts', 'wasm']) {
  cpSync('node_modules/pdfjs-dist/' + folder, output + folder, { recursive: true })
}
for (const [from, to] of Object.entries({
  'tesseract.js/dist/worker.min.js': 'worker.min.js',
  'tesseract.js/dist/worker.min.js.LICENSE.txt': 'worker.min.js.LICENSE.txt',
  'tesseract.js-core/tesseract-core-simd-lstm.wasm.js': 'core.wasm.js',
  '@tesseract.js-data/hin/4.0.0_best_int/hin.traineddata.gz': 'hin.traineddata.gz',
  '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz': 'eng.traineddata.gz',
}))
  cpSync('node_modules/' + from, output + to)

const licenses = [
  'react/LICENSE',
  'react-dom/LICENSE',
  'scheduler/LICENSE',
  '@fontsource-variable/inter/LICENSE',
  'lucide-react/LICENSE',
  'pdfjs-dist/LICENSE',
  'fflate/LICENSE',
  'zxing-wasm/LICENSE',
  'tesseract.js/LICENSE.md',
  'tesseract.js-core/LICENSE',
  'tesseract.js/dist/worker.min.js.LICENSE.txt',
  'idb-keyval/LICENCE',
  'regenerator-runtime/LICENSE',
  'zlibjs/LICENSE',
  'bmp-js/LICENSE',
  'wasm-feature-detect/LICENSE',
  'is-url/LICENSE-MIT',
]
const notes = [
  'Inkveil includes third-party materials. Their respective license terms follow.',
  'ZXing-C++ (https://github.com/zxing-cpp/zxing-cpp) and the Tesseract English and Hindi models (https://github.com/tesseract-ocr/tessdata_fast) are distributed under Apache 2.0.',
  'The @tesseract.js-data/eng and @tesseract.js-data/hin npm packaging by Balearica uses the MIT license.',
  'Additional PDF.js licenses accompany the fonts, character maps, profiles and decoders in vendor/.',
  ...licenses.map((path) => path + '\n\n' + readFileSync('node_modules/' + path, 'utf8')),
]
writeFileSync(output + 'notices.txt', notes.join('\n\n'))
