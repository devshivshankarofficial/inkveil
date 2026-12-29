import { useLayoutEffect, useRef, useState, type PointerEvent, type CSSProperties } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Hand,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  Redo2,
  SquareDashed,
  Undo2,
  X,
} from 'lucide-react'
import {
  between,
  bounds,
  clamp,
  keyOf,
  type Box,
  type Mark,
  type Point,
  type Size,
} from '../core/geometry.ts'
import type { Page } from '../core/document.ts'
import { Tool, useBlob } from './controls.tsx'

export type Mode = 'select' | 'draw' | 'hand' | 'scan'
type Drag =
  | { mode: 'draw'; start: Point }
  | { mode: 'pan'; start: Point; left: number; top: number }
  | { mode: 'move' | 'resize'; start: Point; mark: Mark }
type Props = {
  page: Page
  index: number
  count: number
  hits: Mark[]
  marks: Mark[]
  hovered: string
  hover: (key: string) => void
  selected: string
  select: (key: string) => void
  go: (n: number) => void
  mode: Mode
  setMode: (mode: Mode) => void
  zoom: number
  changeZoom: (direction: number) => void
  undo?: () => void
  redo?: () => void
  preview: boolean
  togglePreview: () => void
  add: (mark: Mark) => void
  change: (mark: Mark, box?: Box) => void
  focus?: Mark
  scanArea: (area: Box) => void
}

const position = (box: Box, page: Size) => ({
  left: (100 * box.x) / page.width + '%',
  top: (100 * box.y) / page.height + '%',
  width: (100 * box.width) / page.width + '%',
  height: (100 * box.height) / page.height + '%',
})
const corners = ['nw', 'ne', 'se', 'sw']

export function Stage(p: Props) {
  const { page, index, zoom, preview, mode } = p
  const image = useBlob(page.image)
  const board = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [drag, setDrag] = useState<Drag>()
  const [draft, setDraft] = useState<Box>()
  const aspect = page.width / page.height
  const pad = size.width < 600 ? 16 : Math.max(28, size.width * 0.057)
  const width = (Math.min(size.width - 2 * pad, (size.height - 22) * aspect, 1100) * zoom) / 100
  const hand = mode === 'hand' || preview
  const scanning = mode === 'scan' && !preview
  const drawing = (mode === 'draw' || scanning) && !preview
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    )
    observer.observe(board.current!)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    const el = board.current!
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
  }, [width, index, page.image])
  useLayoutEffect(() => {
    setDrag(undefined)
    setDraft(undefined)
  }, [width, index, mode, preview])
  useLayoutEffect(() => {
    if (!p.focus || p.focus.page !== index) return
    const el = board.current!
    const target = p.focus
    const left =
      ((target.x + target.width / 2) * width) / page.width +
      paper.current!.offsetLeft -
      el.clientWidth / 2
    const top =
      ((target.y + target.height / 2) * width) / page.width +
      paper.current!.offsetTop -
      el.clientHeight / 2
    el.scrollTo({ left, top })
  }, [p.focus, index, width, page.width])

  function point(e: PointerEvent) {
    const rect = paper.current!.getBoundingClientRect()
    return {
      x: clamp(((e.clientX - rect.left) / rect.width) * page.width, page.width),
      y: clamp(((e.clientY - rect.top) / rect.height) * page.height, page.height),
    }
  }
  function start(e: PointerEvent, mark?: Mark, corner?: string) {
    if (e.button !== 0 || !e.isPrimary) return
    e.stopPropagation()
    board.current!.setPointerCapture(e.pointerId)
    if (hand) {
      const el = board.current!
      setDrag({
        mode: 'pan',
        start: { x: e.clientX, y: e.clientY },
        left: el.scrollLeft,
        top: el.scrollTop,
      })
    } else if (mark && !drawing) {
      p.select(keyOf(mark))
      if (corner) {
        const x = corner.includes('w') ? mark.x + mark.width : mark.x
        const y = corner.includes('n') ? mark.y + mark.height : mark.y
        setDrag({ mode: 'resize', mark, start: { x, y } })
      } else setDrag({ mode: 'move', mark, start: point(e) })
    } else {
      p.select('')
      setDrag({ mode: 'draw', start: point(e) })
    }
  }
  function calculate(e: PointerEvent): Box | undefined {
    if (!drag || drag.mode === 'pan') return
    const end = point(e)
    if (drag.mode === 'move') {
      const mark = drag.mark
      const dx = end.x - drag.start.x,
        dy = end.y - drag.start.y
      if ((Math.hypot(dx, dy) * width) / page.width < 3) return
      return {
        x: clamp(Math.round(mark.x + dx), page.width - mark.width),
        y: clamp(Math.round(mark.y + dy), page.height - mark.height),
        width: mark.width,
        height: mark.height,
      }
    }
    return bounds(between(drag.start, end), page)
  }
  function move(e: PointerEvent) {
    if (!drag || !e.isPrimary) return
    if (drag.mode === 'pan') {
      board.current!.scrollLeft = drag.left + drag.start.x - e.clientX
      board.current!.scrollTop = drag.top + drag.start.y - e.clientY
    } else setDraft(calculate(e))
  }
  function end(e: PointerEvent) {
    if (!drag || !e.isPrimary) return
    const box = calculate(e)
    if (box && (Math.min(box.height, box.width) * width) / page.width >= 3) {
      if (drag.mode === 'draw' && scanning) p.scanArea(box)
      else if (drag.mode === 'draw')
        p.add({ ...box, kind: 'Drawn area', page: index, value: 'Page ' + (index + 1) })
      if (drag.mode === 'move' || drag.mode === 'resize') p.change(drag.mark, box)
    }
    setDrag(undefined)
    setDraft(undefined)
  }
  function hover(mark: Mark) {
    return { onMouseEnter: () => p.hover(keyOf(mark)), onMouseLeave: () => p.hover('') }
  }
  return (
    <section
      className="stage"
      style={{ '--ratio': aspect } as CSSProperties}
      aria-label="Document workspace"
    >
      <div className="toolspace">
        <div className="toolbar floating" role="group" aria-label="Document tools">
          {scanning && (
            <div className="region-help">
              <SquareDashed size={18} />
              Drag around the text <button onClick={() => p.setMode('select')}>Cancel</button>
            </div>
          )}
          {!scanning && !preview && (
            <>
              <Tool
                label="Select"
                shortcut="V"
                aria-pressed={mode === 'select'}
                onClick={() => p.setMode('select')}
              >
                <MousePointer2 size={19} />
              </Tool>
              <Tool
                label="Pan"
                shortcut="H"
                aria-pressed={mode === 'hand'}
                onClick={() => p.setMode('hand')}
              >
                <Hand size={18} />
              </Tool>
              <Tool
                label="Draw box"
                shortcut="R"
                className="draw"
                aria-pressed={mode === 'draw'}
                onClick={() => p.setMode('draw')}
              >
                <SquareDashed size={18} />
                <span>Draw box</span>
              </Tool>
              <div className="rule" />
              <Tool label="Undo" shortcut="Ctrl Z" disabled={!p.undo} onClick={p.undo}>
                <Undo2 size={19} />
              </Tool>
              <Tool label="Redo" shortcut="Ctrl ⇧ Z" disabled={!p.redo} onClick={p.redo}>
                <Redo2 size={19} />
              </Tool>
              <div className="rule" />
            </>
          )}
          <Tool label="Zoom out" shortcut="−" disabled={zoom <= 50} onClick={() => p.changeZoom(-1)}>
            <Minus size={17} />
          </Tool>
          <Tool label={zoom + '% · Reset zoom'} className="zoom" onClick={() => p.changeZoom(0)}>
            {zoom}%
          </Tool>
          <Tool label="Zoom in" shortcut="+" disabled={zoom >= 400} onClick={() => p.changeZoom(1)}>
            <Plus size={17} />
          </Tool>
          <Tool label="Fit page" shortcut="0" className="fit" onClick={() => p.changeZoom(0)}>
            <Maximize size={17} />
          </Tool>
          <div className="rule" />
          {!scanning && (
            <Tool
              label={preview ? 'Exit preview' : 'Preview'}
              shortcut="P"
              className="preview"
              aria-pressed={preview}
              onClick={p.togglePreview}
            >
              {preview ? <EyeOff size={18} /> : <Eye size={18} />}
              <span>{preview ? 'Exit preview' : 'Preview'}</span>
            </Tool>
          )}
        </div>
      </div>
      <div
        ref={board}
        className={'board ' + (hand ? 'pan ' : drawing ? 'drawing ' : '') + (drag ? 'dragging' : '')}
        onPointerDown={(e) => {
          if (hand) start(e)
          else p.select('')
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={() => {
          setDrag(undefined)
          setDraft(undefined)
        }}
      >
        <div className="sheet-wrap">
          <div
            ref={paper}
            className="paper"
            style={{ width: Math.max(0, width), aspectRatio: aspect }}
            onPointerDown={(e) => start(e)}
          >
            <img
              className="raster"
              ref={image}
              draggable={false}
              alt={'Page ' + (index + 1) + ' of ' + p.count}
            />
            {!preview &&
              p.hits.map((hit) => (
                <button
                  key={keyOf(hit)}
                  aria-label={'Redact ' + hit.kind + ' on page ' + (index + 1)}
                  className={
                    'hit ' +
                    (hit.kind === 'Page text' ? 'text-hit ' : '') +
                    (p.hovered === keyOf(hit) ? 'hover' : '')
                  }
                  style={position(hit, page)}
                  {...hover(hit)}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => p.add(hit)}
                />
              ))}
            {p.marks.map((mark) => {
              const key = keyOf(mark)
              const selected = !preview && p.selected === key && mode === 'select'
              const moving = drag && 'mark' in drag && drag.mark === mark
              const style = position(moving && draft ? draft : mark, page)
              return (
                <div
                  key={key}
                  className={
                    'mask ' +
                    (selected ? 'selected ' : '') +
                    (!preview && key === p.hovered ? 'hover' : '')
                  }
                  style={style}
                  {...hover(mark)}
                  onPointerDown={(e) => start(e, mark)}
                >
                  {selected && (
                    <>
                      {corners.map((corner) => (
                        <span
                          key={corner}
                          className={'handle ' + corner}
                          onPointerDown={(e) => start(e, mark, corner)}
                        />
                      ))}
                      <button
                        aria-label="Remove box"
                        className="remove"
                        style={{ top: (mark.y * width) / page.width < 34 ? 'calc(100% + 7px)' : -32 }}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => p.change(mark)}
                      >
                        <X size={15} />
                      </button>
                    </>
                  )}
                </div>
              )
            })}
            {draft && drag?.mode === 'draw' && (
              <div className={scanning ? 'mask region' : 'mask draft'} style={position(draft, page)} />
            )}
          </div>
        </div>
      </div>
      <div className="page-space">
        <div className="pager floating">
          <Tool
            label="Previous page"
            shortcut="←"
            disabled={index === 0}
            onClick={() => p.go(index - 1)}
          >
            <ChevronLeft size={17} />
          </Tool>
          <span className="page-picker">
            Page <b>{index + 1}</b> of <b>{p.count}</b>
            {p.count > 1 && (
              <>
                <span aria-hidden="true"> ▾</span>
                <select
                  aria-label="Jump to page"
                  value={index}
                  onKeyDown={(e) => e.stopPropagation()}
                  onChange={(e) => p.go(Number(e.target.value))}
                >
                  {Array.from({ length: p.count }, (_, i) => (
                    <option key={i} value={i}>
                      Page {i + 1}
                    </option>
                  ))}
                </select>
              </>
            )}
          </span>
          <Tool
            label="Next page"
            shortcut="→"
            disabled={index === p.count - 1}
            onClick={() => p.go(index + 1)}
          >
            <ChevronRight size={17} />
          </Tool>
        </div>
      </div>
    </section>
  )
}
