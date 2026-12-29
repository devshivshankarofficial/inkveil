import { useEffect, useState } from 'react'
import {
  AlertCircle,
  Check,
  CircleCheck,
  Download,
  EyeOff,
  LoaderCircle,
  ScanText,
  ShieldCheck,
  SquareDashed,
} from 'lucide-react'
import { asset } from '../core/assets.ts'
import type { Source } from '../core/document.ts'
import { exportCopy } from '../core/export.ts'
import type { Mark } from '../core/geometry.ts'
import { Dialog } from './controls.tsx'

export function Guide({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to use Inkveil" onClose={onClose}>
      <div className="guide">
        <p>
          Open or drop a PDF, PNG or JPEG up to 40 MB. PDFs can have up to 30 pages. You can also paste a
          screenshot.
        </p>
        <h3>
          <ScanText size={17} />
          Find sensitive details
        </h3>
        <p>
          Detected lists possible private details across the document. Click a highlight or its + button.
          Page text lets you cover any recognized word or line, even when Detected shows zero.
        </p>
        <p>
          Use Scan text for English or Hindi OCR on one page, several pages or a selected area. Search
          checks all pages with text. Scans can miss words or misread letters.
        </p>
        <h3>
          <SquareDashed size={17} />
          Cover anything missed
        </h3>
        <p>
          Drag across the page to draw a black box. Select a box to move, resize or delete it. Leave a
          little space around the private details.
        </p>
        <h3>
          <ShieldCheck size={17} />
          Review before sharing
        </h3>
        <p>
          Check each page in Preview. Scan visible text reads a fresh image with the boxes applied. Use +
          to cover a remaining line. Check photos and codes by eye. The new copy contains only page
          images. The original stays unchanged.
        </p>
        <div className="shortcuts">
          {[
            ['Select', 'V'],
            ['Pan', 'H'],
            ['Draw box', 'R'],
            ['Search', '/'],
            ['Preview', 'P'],
            ['Fit page', '0'],
            ['Undo', 'Ctrl / ⌘ Z'],
            ['Redo', '⇧ Ctrl / ⌘ Z'],
          ].map(([name, key]) => (
            <span key={key}>
              {name}
              <kbd>{key}</kbd>
            </span>
          ))}
        </div>
      </div>
    </Dialog>
  )
}

export function Privacy({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Private by design" onClose={onClose}>
      <p>
        Inkveil processes documents in this browser. The web app loads tools from its own site. The
        standalone edition includes them in one HTML file. Neither sends your file or search terms to a
        server.
      </p>
      <p>
        Your session stays in memory. Close the file or reload to clear the workspace. Downloads remain
        on your device. For sensitive work, use the offline build in a trusted browser without
        extensions.
      </p>
      <p>
        Exports replace marked pixels with opaque black and omit the original text layer and metadata.
        Always check the visible content yourself.
      </p>
      <a
        className="notices"
        href={asset('/vendor/notices.txt', 'text/plain')}
        download="inkveil-notices.txt"
      >
        Download third-party notices
      </a>
      <button className="secondary block" onClick={onClose}>
        Got it
      </button>
    </Dialog>
  )
}

type ExportProps = {
  source: Source
  marks: Mark[]
  remaining: Mark[]
  redact: () => void
  onClose: () => void
}
export function ExportDialog({ source, marks, remaining, redact, onClose }: ExportProps) {
  const [progress, setProgress] = useState('Preparing a new copy…')
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  const format = source.type === 'pdf' ? 'pdf' : 'png'
  const fileName = 'redacted.' + format
  useEffect(() => {
    if (!marks.length) return
    let gone = false,
      objectUrl = ''
    exportCopy(source.pages, marks, format, (status) => {
      if (!gone) setProgress(status)
    })
      .then((file) => {
        if (gone) return
        objectUrl = URL.createObjectURL(file)
        setUrl(objectUrl)
      })
      .catch(() => {
        if (!gone) setFailed(true)
      })
    return () => {
      gone = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [source, marks, format])

  if (!marks.length)
    return (
      <Dialog title="Choose what to redact" onClose={onClose}>
        <p>Highlights are suggestions. Select one or draw a box before exporting.</p>
        <div className="modal-actions">
          <button className="secondary" onClick={onClose}>
            Back to editor
          </button>
          {!!remaining.length && (
            <button className="primary" onClick={redact}>
              <EyeOff size={17} /> Redact all {remaining.length}
            </button>
          )}
        </div>
      </Dialog>
    )
  const incomplete = source.pages.filter((p) => p.repair && !p.ocr).length
  const pages = source.pages.length
  const partial = source.pages.filter((p) => p.region && !p.ocr).length
  const textless = source.pages.filter((p) => !p.lines.length).length
  return (
    <Dialog
      title={failed ? 'Export stopped' : url ? 'Redacted copy ready' : 'Preparing your copy'}
      onClose={onClose}
    >
      {failed ? (
        <>
          <p>
            Inkveil couldn’t create and verify the file. No download was made. Try a smaller document or
            redraw the boxes and try again.
          </p>
          <button className="secondary" onClick={onClose}>
            Back to editor
          </button>
        </>
      ) : !url ? (
        <div className="working" role="status">
          <LoaderCircle className="spin" size={20} />
          {progress}
        </div>
      ) : (
        <>
          <div className="file-info">
            <CircleCheck size={23} />
            <span>
              <strong>{fileName}</strong>
              {pages} {pages === 1 ? 'page' : 'pages'} · {marks.length}{' '}
              {marks.length === 1 ? 'redaction' : 'redactions'}
            </span>
          </div>
          <ul className="checks">
            <li>
              <Check size={16} />
              Reopened and checked all marked pixels
            </li>
            {format === 'pdf' && (
              <li>
                <Check size={16} />
                No text layer, annotations or form fields
              </li>
            )}
            <li>
              <Check size={16} />
              Original metadata excluded
            </li>
          </ul>
          {!!remaining.length && (
            <div className="warning">
              <AlertCircle size={17} />
              <span>
                {remaining.length} detected {remaining.length === 1 ? 'item is' : 'items are'} still
                visible. <button onClick={redact}>Redact remaining</button>
              </span>
            </div>
          )}
          {incomplete > 0 && (
            <p className="warning">
              Incomplete PDF text on {incomplete} {incomplete === 1 ? 'page' : 'pages'}. Scan again or
              check manually before sharing.
            </p>
          )}
          {partial > 0 && (
            <p>
              Only selected areas were scanned on {partial} {partial === 1 ? 'page' : 'pages'}. Check the
              rest of each page manually.
            </p>
          )}
          {textless > 0 && (
            <p>
              {textless} {textless === 1 ? 'page has' : 'pages have'} no searchable text. Check for
              details in images.
            </p>
          )}
          <p>
            The check covers only marked pixels. Review any remaining names, IDs, photos and signatures
            before sharing.{' '}
            {format === 'pdf'
              ? 'The PDF is image-only. Selectable text, links and digital signatures are lost.'
              : 'The new PNG is opaque.'}
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={onClose}>
              Back to editor
            </button>
            <a className="dark" href={url} download={fileName}>
              <Download size={17} />
              Download {format.toUpperCase()}
            </a>
          </div>
        </>
      )}
    </Dialog>
  )
}
