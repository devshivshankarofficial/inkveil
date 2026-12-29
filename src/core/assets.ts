// The portable edition carries its resources in a non-executable JSON block.
// The hosted app loads the same public assets from its own origin on demand.
import { unzlibSync } from 'fflate'

const embedded = document.getElementById('inkveil-resources')
const files: Record<string, string> | null = embedded ? JSON.parse(embedded.textContent!) : null
embedded?.remove()

function resource(path: string) {
  if (!files?.[path]) throw new Error('Missing application resource.')
  const compressed = Uint8Array.from(atob(files[path]), (char) => char.charCodeAt(0))
  return unzlibSync(compressed) as Uint8Array<ArrayBuffer>
}

const urls = new Map<string, string>()
export function asset(path: string, type: string) {
  if (!files) return new URL(path, location.href).href
  if (!urls.has(path)) {
    const blob = new Blob([resource(path)], { type })
    urls.set(path, URL.createObjectURL(blob))
  }
  return urls.get(path)!
}

export type Sample = 'flight' | 'rail'
export async function sampleFile(sample: Sample = 'flight') {
  const path = sample === 'rail' ? '/rail-ticket.pdf' : '/flight-itinerary.pdf'
  const data = files ? resource(path) : await (await fetch(path)).arrayBuffer()
  return new File([data], sample === 'rail' ? 'Rail ticket.pdf' : 'Flight itinerary.pdf', {
    type: 'application/pdf',
  })
}

class EmbeddedData {
  async fetch({ kind, filename }: { kind: string; filename: string }) {
    const folders: Record<string, string> = {
      cMapUrl: 'cmaps',
      wasmUrl: 'wasm',
      standardFontDataUrl: 'standard_fonts',
    }
    return resource('/vendor/' + folders[kind] + '/' + filename)
  }
}

const vendor = files ? '' : new URL('/vendor/', location.href).href
export const pdfResources = files
  ? { BinaryDataFactory: EmbeddedData, useWorkerFetch: false }
  : {
      cMapUrl: vendor + 'cmaps/',
      standardFontDataUrl: vendor + 'standard_fonts/',
      wasmUrl: vendor + 'wasm/',
      iccUrl: vendor + 'iccs/',
    }

// Tesseract expects a directory containing one file per language. A file://
// build has no directory, so its dedicated worker maps just those two model
// requests to local blobs. The rest of the application keeps its normal fetch.
function embeddedWorker() {
  const path = 'local-ocr-worker'
  if (!urls.has(path)) {
    const models = Object.fromEntries(
      ['eng', 'hin'].map((code) => {
        const name = code + '.traineddata.gz'
        return [name, asset('/vendor/' + name, 'application/gzip')]
      }),
    )
    const localModels = `
    {
      const models=${JSON.stringify(models)}
      const load=self.fetch.bind(self)
      self.fetch=(url,options)=>{
        const prefix=self.location.href+'#models/'
        if(typeof url!=='string'||!url.startsWith(prefix)||!Object.hasOwn(models,url.slice(prefix.length))){
          return Promise.reject(new Error('Unknown offline model'))
        }
        return load(models[url.slice(prefix.length)],options)
      }
    }
    `
    urls.set(
      path,
      URL.createObjectURL(
        new Blob([localModels, resource('/vendor/worker.min.js')], { type: 'text/javascript' }),
      ),
    )
  }
  return urls.get(path)!
}

export function ocrResources(language: 'eng' | 'hin') {
  const workerPath = files ? embeddedWorker() : asset('/vendor/worker.min.js', 'text/javascript')
  return {
    models: language === 'eng' ? 'eng' : 'eng+hin',
    langPath: files ? workerPath + '#models' : vendor,
    // The worker identifies explicit builds by the .js suffix, even for blobs.
    corePath: asset('/vendor/core.wasm.js', 'text/javascript') + (files ? '#core.js' : ''),
    workerPath,
  }
}
