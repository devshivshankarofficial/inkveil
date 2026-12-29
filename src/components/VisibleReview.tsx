import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, Plus, ScanText } from 'lucide-react'
import type { Page } from '../core/document.ts'
import { markedImage } from '../core/export.ts'
import { scanPages } from '../core/ocr.ts'
import { pageText } from '../core/text.ts'
import { covers, keyOf, type Mark } from '../core/geometry.ts'

type Props = { page: Page; index: number; marks: Mark[]; add: (marks: Mark[]) => void }

// This check runs on the blacked-out raster only. Do not feed the source PDF
// text or previous OCR into a list shown while the original is hidden.
export function VisibleReview({ page, index, marks, add }: Props) {
  const [lines, setLines] = useState<Mark[]>()
  const [progress, setProgress] = useState('')
  const [failed, setFailed] = useState(false)
  const [limit, setLimit] = useState(12)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  async function review() {
    const controller = new AbortController()
    pending.current = controller
    setProgress('Preparing preview…')
    setFailed(false)
    setLines(undefined)
    try {
      const image = await markedImage(page, marks)
      const clean = { ...page, image, lines: [], repair: false, ocr: false, region: false }
      controller.signal.throwIfAborted()
      await scanPages({
        pages: [clean],
        indices: [0],
        language: 'hin',
        signal: controller.signal,
        progress: (message) => setProgress(message.replace('page 1 of 1', 'preview')),
        onPage: (_, output) => {
          setLines(pageText(output.lines, index, page, 'lines', marks))
        },
      })
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setProgress('')
      }
    }
  }
  const local = marks.filter((m) => m.page === index)
  const visible = lines?.filter((line) => !local.some((m) => covers(m, line)))
  return (
    <section className="visible-review" aria-label="Visible text check">
      <h3>What can others still read?</h3>
      <p>Scan the blacked-out image on this device. Check photos, signatures and small print by eye.</p>
      {progress ? (
        <div className="check-progress" role="status">
          <LoaderCircle size={16} className="spin" />
          {progress}
          <button onClick={() => pending.current?.abort()}>Stop</button>
        </div>
      ) : (
        <button className="secondary block" onClick={review}>
          <ScanText size={16} />
          {lines ? 'Check this page again' : 'Scan visible text'}
        </button>
      )}
      {failed && (
        <p className="warning">Couldn’t scan the preview. Check the visible details manually.</p>
      )}
      {visible && (
        <>
          <p role="status">
            {visible.length
              ? visible.length +
                ' text ' +
                (visible.length === 1 ? 'area' : 'areas') +
                ' found. Use + to cover a whole line.'
              : 'No more lines recognized. OCR can miss visible details.'}
          </p>
          <ul>
            {visible.slice(0, limit).map((hit) => (
              <li key={keyOf(hit)}>
                <span dir="auto">{hit.value}</span>
                <button
                  className="add"
                  aria-label={'Cover line ' + hit.value}
                  title="Cover this line"
                  onClick={() => add([hit])}
                >
                  <Plus size={16} />
                </button>
              </li>
            ))}
          </ul>
          {visible.length > limit && (
            <button className="more" onClick={() => setLimit(limit + 20)}>
              Show more
            </button>
          )}
        </>
      )}
    </section>
  )
}
