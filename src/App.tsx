import { includeRepeated } from './core/repeated.ts'
import { visualMarks } from './core/visuals.ts'
import { asset, sampleFile, type Sample } from './core/assets.ts'
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  CircleHelp,
  Download,
  FileText,
  FolderOpen,
  LoaderCircle,
  Upload,
  X,
} from 'lucide-react'
import { detect, search } from './core/detect.ts'
import { InputError, openFile, type Source } from './core/document.ts'
import { scanPages, type Language, type Scope } from './core/ocr.ts'
import { ScanDialog } from './components/ScanDialog.tsx'
import { pageText, type Granularity } from './core/text.ts'
import { covers, keyOf, type Mark, type Box } from './core/geometry.ts'
import { editHistory, initialHistory } from './core/history.ts'
import { Stage, type Mode } from './components/Stage.tsx'
import { Panel } from './components/Panel.tsx'
import { Dialog, Tool } from './components/controls.tsx'
import { Guide, Privacy, ExportDialog } from './components/Dialogs.tsx'

const zoomSteps = [50, 75, 100, 125, 150, 175, 200, 250, 300, 350, 400]
type Modal = 'guide' | 'privacy' | 'export' | 'scan' | 'replace' | 'clear'

export function App() {
  const [source, setSource] = useState<Source>()
  const [busy, setBusy] = useState('Opening the sample…')
  const [error, setError] = useState('')
  const [modal, setModal] = useState<Modal>()
  const [dropping, setDropping] = useState(false)
  const [replacement, setReplacement] = useState<File>()
  const fileInput = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [index, setIndex] = useState(0)
  const [history, edit] = useReducer(editHistory, initialHistory)
  const marks = history.present
  const [mode, setTool] = useState<Mode>('select')
  const [zoom, setZoom] = useState(100)
  const [tab, setTab] = useState<'detected' | 'text' | 'redacted'>('detected')
  const [granularity, setGranularity] = useState<Granularity>('lines')
  const [language, setLanguage] = useState<Language>('eng')
  const [scope, setScope] = useState<Scope>('page')
  const [scanning, setScanning] = useState<AbortController>()
  const [query, setText] = useState('')
  const [hovered, hover] = useState('')
  const [selected, select] = useState('')
  const [focus, setFocus] = useState<Mark>()
  const [preview, setPreview] = useState(false)
  const page = source?.pages[index]

  const missing = source?.pages.filter((p) => !p.lines.length).length ?? 0
  const detections = useMemo(
    () =>
      source
        ? includeRepeated(
            source.pages,
            source.pages.map((p, i) => {
              const hits = detect(p.lines, i, p)
              const extra = (m: Mark) => ['Age', 'Gender', 'Coach / berth'].includes(m.kind)
              return [
                ...visualMarks(p, i),
                ...hits.filter((h) => !extra(h)),
                ...p.codes,
                ...hits.filter(extra),
              ]
            }),
          )
        : [],
    [source],
  )
  const remaining = useMemo(
    () => detections.filter((hit) => !marks.some((m) => covers(m, hit))),
    [detections, marks],
  )
  const items = useMemo(
    () =>
      query.trim()
        ? (source?.pages
            .flatMap((p, i) => search(p.lines, query, i, p))
            .filter((hit) => !marks.some((m) => covers(m, hit))) ?? [])
        : tab === 'text' && page
          ? pageText(page.lines, index, page, granularity, marks)
          : remaining,
    [query, source, marks, remaining, tab, page, index, granularity],
  )

  function done() {
    setModal(undefined)
    setReplacement(undefined)
    setError('')
  }
  function go(n: number) {
    if (n < 0 || !source || n >= source.pages.length) return
    setIndex(n)
    select('')
    hover('')
    setFocus(undefined)
  }
  function setMode(next: Mode) {
    setTool(next)
    select('')
  }
  function setQuery(next: string) {
    setText(next)
    setTab('detected')
    hover('')
  }
  function togglePreview() {
    setPreview(!preview)
    setMode('select')
    hover('')
  }
  function zoomBy(direction: number) {
    setFocus(undefined)
    setZoom((n) => (direction === 0 ? 100 : (zoomSteps[zoomSteps.indexOf(n) + direction] ?? n)))
  }
  const undo = history.past.length
    ? () => {
        edit('undo')
        select('')
        hover('')
      }
    : undefined
  const redo = history.future.length
    ? () => {
        edit('redo')
        select('')
        hover('')
      }
    : undefined

  function navigate(item: Mark) {
    go(item.page)
    setMode('select')
    if (marks.includes(item)) select(keyOf(item))
    setFocus({ ...item })
    hover(keyOf(item))
  }
  function add(batch: Mark[]) {
    if (!batch.length) return
    const unique = new Map([...marks, ...batch].map((m) => [keyOf(m), m]))
    edit([...unique.values()])
    hover('')
    if (batch.length === 1) {
      const item = batch[0]
      if (item.page !== index) go(item.page)
      if (item.kind === 'Drawn area' && mode === 'select') select(keyOf(item))
      else select('')
    } else select('')
  }
  function change(mark: Mark, box?: Box) {
    const replacement = box ? { ...mark, ...box } : null
    const other = marks.filter((m) => m !== mark)
    if (replacement && !other.some((m) => keyOf(m) === keyOf(replacement))) other.push(replacement)
    edit(other)
    select(replacement ? keyOf(replacement) : '')
    hover('')
  }

  function resetEditor() {
    setIndex(0)
    setPreview(false)
    setMode('select')
    setZoom(100)
    setFocus(undefined)
    setQuery('')
    setGranularity('lines')
    edit('reset')
  }

  async function load(file?: File, sample: Sample = 'flight') {
    done()
    setBusy('Opening document…')
    // Closing a file must release the session even if the sample cannot load.
    if (!file) {
      setSource(undefined)
      resetEditor()
    }
    try {
      const incoming = file ?? (await sampleFile(sample))
      const fresh = await openFile(incoming, !file, setBusy)
      resetEditor()
      const repair = fresh.pages.flatMap((p, i) => (p.repair ? [i] : []))
      setLanguage(repair.length ? 'hin' : 'eng')
      if (repair.length) {
        const controller = new AbortController()
        setScanning(controller)
        try {
          await scanPages({
            pages: fresh.pages,
            indices: repair,
            language: 'hin',
            signal: controller.signal,
            progress: setBusy,
            onPage: (i, p) => {
              fresh.pages[i] = p
            },
          })
        } catch {
          // Keep the document editable even when OCR fails or is stopped.
          // Pages still needing attention remain flagged in the review panel.
        } finally {
          setScanning(undefined)
        }
      }
      setSource(fresh)
    } catch (e) {
      setError(
        e instanceof InputError
          ? e.message
          : 'Could not load the sample. Open your own PDF, PNG or JPEG.',
      )
    } finally {
      setBusy('')
    }
  }
  function replace(file?: File) {
    if (busy) return
    if (marks.length && !source?.sample) {
      setReplacement(file)
      setModal('replace')
    } else void load(file)
  }
  function openScan(next: Scope = 'page') {
    setScope(next)
    setModal('scan')
  }
  async function recognize(scope: Scope, lang: Language, area?: Box) {
    if (!source || !page) return
    done()
    setLanguage(lang)
    if (scope === 'region' && !area) {
      setMode('scan')
      return
    }
    setMode('select')
    const indices = source.pages.flatMap((p, i) =>
      scope === 'all' || (scope === 'missing' ? !p.lines.length : index === i) ? [i] : [],
    )
    const controller = new AbortController()
    const pages = source.pages.slice()
    setScanning(controller)
    let completed = 0
    try {
      await scanPages({
        pages,
        indices,
        area,
        language: lang,
        signal: controller.signal,
        progress: setBusy,
        onPage: (i, updated) => {
          pages[i] = updated
          completed++
        },
      })
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof InputError
            ? e.message
            : 'Text recognition failed. You can still draw boxes manually.',
        )
    } finally {
      if (completed) {
        setSource({ ...source, pages })
        const current = pages[index]
        const ordinary =
          current.lines.length &&
          !current.codes.length &&
          !visualMarks(current, index).length &&
          !detect(current.lines, index, current).length
        if (!query.trim() || area) {
          setText('')
          setTab(area || ordinary ? 'text' : 'detected')
          setGranularity('lines')
        }
        hover('')
      }
      setBusy('')
      setScanning(undefined)
    }
  }

  useEffect(() => {
    void load()
  }, [])
  useEffect(() => {
    function paste(event: ClipboardEvent) {
      if (busy || modal || error || event.target instanceof HTMLInputElement) return
      const file = event.clipboardData?.files[0]
      if (file) {
        event.preventDefault()
        replace(file)
      }
    }
    function keydown(e: KeyboardEvent) {
      if (modal || busy || error || !source || e.altKey) return
      const cmd = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()
      if (e.target instanceof HTMLInputElement) {
        if (key === 'escape') {
          setQuery('')
          input.current?.blur()
        }
        return
      }
      if ((cmd && key === 'f') || key === '/') {
        e.preventDefault()
        if (preview) togglePreview()
        requestAnimationFrame(() => input.current?.focus())
        return
      }
      if (cmd) {
        if (key === 'o') {
          e.preventDefault()
          fileInput.current?.click()
        }
        if (key === 'z' || key === 'y') {
          e.preventDefault()
          if (!preview) (key === 'y' || e.shiftKey ? redo : undo)?.()
        }
        return
      }
      if (key === 'escape') {
        if (preview) togglePreview()
        else {
          setMode('select')
          setQuery('')
        }
      }
      if (key === 'p') togglePreview()
      if (key === '?') setModal('guide')
      if (key === '0') zoomBy(0)
      if (key === '+' || key === '=') zoomBy(1)
      if (key === '-') zoomBy(-1)
      if (key === 'arrowleft') go(index - 1)
      if (key === 'arrowright') go(index + 1)
      if (preview) return
      if (key === 'r') setMode('draw')
      if (key === 'v') setMode('select')
      if (key === 'h') setMode('hand')
      if (key === 'delete' || key === 'backspace') {
        const mark = marks.find((m) => keyOf(m) === selected)
        if (mark) {
          e.preventDefault()
          change(mark)
        }
      }
    }
    window.addEventListener('paste', paste)
    window.addEventListener('keydown', keydown)
    return () => {
      window.removeEventListener('paste', paste)
      window.removeEventListener('keydown', keydown)
    }
  })

  return (
    <main
      className="app"
      onDragOver={(e) => {
        e.preventDefault()
        if (!busy && !modal && !error) setDropping(true)
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDropping(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDropping(false)
        if (modal || error || busy) return
        if (e.dataTransfer.files.length !== 1) setError('Please drop one PDF, PNG or JPEG at a time.')
        else replace(e.dataTransfer.files[0])
      }}
    >
      <header className="topbar" inert={!!busy}>
        <h1>
          <img src={asset('/inkveil.svg', 'image/svg+xml')} alt="" />
          Inkveil
        </h1>
        {source && (
          <div className="filename">
            <FileText size={17} />
            <span title={source.name} dir="auto">
              {source.name}
            </span>
            {source.sample ? (
              <button
                className="sample-switch"
                title="Switch between the flight and rail samples"
                onClick={() =>
                  void load(undefined, source.name === 'Flight itinerary.pdf' ? 'rail' : 'flight')
                }
              >
                <ArrowLeftRight size={13} />
                {source.name === 'Flight itinerary.pdf' ? 'Try rail ticket' : 'Try flight sample'}
              </button>
            ) : (
              <Tool label="Close file" onClick={() => replace()}>
                <X size={15} />
              </Tool>
            )}
          </div>
        )}
        <div className="actions">
          <Tool
            className="help"
            label="Help and shortcuts"
            shortcut="?"
            onClick={() => setModal('guide')}
          >
            <CircleHelp size={19} />
            <span>Help</span>
          </Tool>
          <input
            type="file"
            ref={fileInput}
            aria-label="Choose file"
            hidden
            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/jpeg,image/png"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) replace(f)
              e.target.value = ''
            }}
          />
          <button className="secondary" disabled={!!busy} onClick={() => fileInput.current?.click()}>
            <FolderOpen size={17} /> Open file
          </button>
          <button className="dark" disabled={!source || !!busy} onClick={() => setModal('export')}>
            <Download size={17} /> Export
          </button>
        </div>
      </header>
      {page && source ? (
        <div className="editor" inert={!!busy}>
          <Stage
            page={page}
            index={index}
            count={source.pages.length}
            hits={mode === 'scan' ? [] : items.filter((m) => m.page === index)}
            scanArea={(box) => void recognize('region', language, box)}
            marks={marks.filter((m) => m.page === index)}
            hovered={hovered}
            hover={hover}
            selected={selected}
            select={select}
            go={go}
            mode={mode}
            setMode={setMode}
            zoom={zoom}
            changeZoom={zoomBy}
            undo={undo}
            redo={redo}
            preview={preview}
            togglePreview={togglePreview}
            add={(m) => add([m])}
            change={change}
            focus={focus}
          />
          <Panel
            page={page}
            index={index}
            count={source.pages.length}
            remaining={remaining.length}
            marks={marks}
            items={items}
            preview={preview}
            togglePreview={togglePreview}
            query={query}
            setQuery={setQuery}
            input={input}
            tab={tab}
            setTab={(next) => {
              setTab(next)
              setMode('select')
              hover('')
            }}
            granularity={granularity}
            setGranularity={setGranularity}
            missing={missing}
            hovered={hovered}
            hover={hover}
            navigate={navigate}
            add={add}
            clear={() => setModal('clear')}
            remove={(m) => change(m)}
            scan={openScan}
            info={() => setModal('privacy')}
            draw={() => setMode('draw')}
          />
        </div>
      ) : !busy ? (
        <div className="welcome">
          <FolderOpen size={36} />
          <h2>Open a document to begin</h2>
          <button className="secondary" onClick={() => void load()}>
            Load sample
          </button>
        </div>
      ) : null}
      {dropping && (
        <div className="drop">
          <Upload size={32} />
          Drop a PDF, PNG or JPEG to open
        </div>
      )}
      {busy && (
        <div role="status" className="loading">
          <div className="floating">
            <LoaderCircle size={20} className="spin" />
            {busy}
            {scanning && (
              <button className="secondary" onClick={() => scanning.abort()}>
                Stop scan
              </button>
            )}
          </div>
        </div>
      )}
      {error && (
        <Dialog title="Couldn’t finish that step" onClose={done}>
          <p>{error}</p>
          <button className="secondary block" onClick={done}>
            Close
          </button>
        </Dialog>
      )}
      {modal === 'guide' && <Guide onClose={done} />}
      {modal === 'privacy' && <Privacy onClose={done} />}
      {modal === 'export' && source && (
        <ExportDialog
          source={source}
          marks={marks}
          remaining={remaining}
          review={(i) => {
            done()
            setPreview(false)
            setMode('select')
            setQuery('')
            setZoom(100)
            go(i)
          }}
          redact={() => {
            add(remaining)
            setQuery('')
            if (preview) togglePreview()
            done()
          }}
          onClose={done}
        />
      )}
      {modal === 'clear' && (
        <Dialog title="Clear all redactions?" onClose={done}>
          <p>
            Remove {marks.length} {marks.length === 1 ? 'box' : 'boxes'} across the document? The
            original content will be visible again. You can undo this in one step.
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={done}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                edit([])
                setMode('select')
                setQuery('')
                hover('')
                done()
              }}
            >
              Clear all
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'replace' && (
        <Dialog title="Close this file?" onClose={done}>
          <p>
            Opening {replacement ? 'a different file' : 'the sample'} will clear these edits. Download
            your redacted copy first if you want to keep it.
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={done}>
              Cancel
            </button>
            <button className="dark" onClick={() => void load(replacement)}>
              Close file
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'scan' && source && (
        <ScanDialog
          initial={scope}
          language={language}
          count={source.pages.length}
          index={index}
          missing={missing}
          onClose={done}
          onScan={recognize}
        />
      )}
    </main>
  )
}
