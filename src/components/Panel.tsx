import { VisibleReview } from './VisibleReview.tsx'
import { pageText } from '../core/text.ts'
import { useState, type RefObject } from 'react'
import {
  Image,
  Link,
  PenLine,
  FileBadge,
  School,
  AtSign,
  TextCursorInput,
  Users,
  Armchair,
  Receipt,
  Barcode,
  CalendarDays,
  Check,
  ScanEye,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Hash,
  IdCard,
  Mail,
  MapPin,
  Phone,
  Plus,
  QrCode,
  ScanText,
  Search,
  ShieldCheck,
  SquareDashed,
  Ticket,
  Trash2,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { keyOf, type Mark, type Kind } from '../core/geometry.ts'
import type { Granularity } from '../core/text.ts'
import type { Scope } from '../core/ocr.ts'
import type { Page } from '../core/document.ts'
import { Tool } from './controls.tsx'

const icons: Record<Kind, LucideIcon> = {
  Name: UserRound,
  'Registration number': IdCard,
  'School code': Hash,
  School: School,
  'Roll number': Hash,
  'Certificate number': FileBadge,
  'Issue date': CalendarDays,
  'Family member': Users,
  'Birth date in words': CalendarDays,
  'Postal code': MapPin,
  Marks: Hash,
  Category: IdCard,
  'Verification link': Link,
  'Verification token': Hash,
  'Signed by': PenLine,
  Place: MapPin,
  'Certificate details': FileBadge,
  'Possible photo': Image,
  'Possible signature': PenLine,

  'Passenger name area': UserRound,
  PNR: Ticket,
  'Transaction ID': Receipt,
  'Ticket number': Ticket,
  'Reference number': Hash,
  'Coach / berth': Armchair,
  Age: CalendarDays,
  Gender: Users,
  'Page text': TextCursorInput,
  'Email address': Mail,
  'Booking reference': Ticket,
  'Phone number': Phone,
  'Payment card': CreditCard,
  'Social Security number': Hash,
  'ID number': IdCard,
  'Account number': AtSign,
  Address: MapPin,
  'Date of birth': CalendarDays,
  'QR code': QrCode,
  Barcode: Barcode,
  'Drawn area': SquareDashed,
  'Search result': Search,
}

type Tab = 'detected' | 'text' | 'redacted'
type Props = {
  page: Page
  index: number
  count: number
  remaining: number
  marks: Mark[]
  items: Mark[]
  preview: boolean
  togglePreview: () => void
  query: string
  setQuery: (query: string) => void
  input: RefObject<HTMLInputElement | null>
  tab: Tab
  setTab: (tab: Tab) => void
  granularity: Granularity
  setGranularity: (granularity: Granularity) => void
  missing: number
  hovered: string
  hover: (key: string) => void
  navigate: (item: Mark) => void
  add: (items: Mark[]) => void
  clear: () => void
  remove: (item: Mark) => void
  scan: (scope?: Scope) => void
  info: () => void
  draw: () => void
}

export function Panel(p: Props) {
  const searching = !!p.query.trim()
  const marked = p.tab === 'redacted' && !searching
  const textMode = p.tab === 'text' && !searching
  const words = p.page.lines.flatMap((l) => l.words)
  const weak = words.filter((w) => w.confidence !== undefined && w.confidence < 60).length
  const wordCount = words.length + ' ' + (words.length === 1 ? 'word' : 'words')
  const scanned = p.page.ocr || p.page.region
  const noun = p.granularity === 'words' ? 'word' : 'line'
  const hits = marked ? p.marks : p.items
  const [shown, setShown] = useState(100)
  const covered = p.marks.length > 0 && !p.remaining
  const Icon = marked ? SquareDashed : searching ? Search : covered ? ScanEye : ScanText
  const unknown = p.page.lines.length === 0
  const left =
    covered || p.preview ? pageText(p.page.lines, p.index, p.page, 'words', p.marks).length : 0
  const notice =
    p.page.repair && !p.page.ocr
      ? 'This PDF has incomplete text. Scan the page and check all visible details.'
      : p.page.repair
        ? 'This page needed OCR. Compare the highlighted areas with the original, especially names and numbers.'
        : ''
  const emptyTitle = marked
    ? 'No redactions yet'
    : searching
      ? 'No unmarked matches'
      : unknown
        ? scanned
          ? 'No words recognized'
          : 'No text layer'
        : textMode
          ? 'Recognized text covered'
          : covered
            ? 'Review what’s still visible'
            : 'No privacy matches'
  return (
    <aside className="panel" aria-label="Redactions">
      {p.preview ? (
        <div className="preview-info">
          <div className="title-row">
            <h2>Preview</h2>
            <Eye size={21} />
          </div>
          <div className="preview-count">
            <b>
              {p.marks.length} {p.marks.length === 1 ? 'redaction' : 'redactions'}
            </b>
            <span>{p.marks.filter((m) => m.page === p.index).length} on this page</span>
          </div>
          <p>Only black boxes hide information. Check every page before exporting.</p>
          {notice && <p className="warning">{notice}</p>}
          {!!p.remaining && (
            <p className="warning">
              {p.remaining} detected {p.remaining === 1 ? 'item is' : 'items are'} still visible.
            </p>
          )}
          <button className="secondary block" onClick={p.togglePreview}>
            Exit preview
          </button>
          <VisibleReview
            key={p.index}
            index={p.index}
            marks={p.marks.filter((m) => m.page === p.index)}
            page={p.page}
            add={p.add}
          />
        </div>
      ) : (
        <>
          <div className="panel-header">
            <div className="title-row">
              <h2>Redactions</h2>
              <Tool
                label={(scanned ? 'Rescan' : 'Scan text') + ' with OCR'}
                className="ocr"
                onClick={() => p.scan()}
              >
                <ScanText size={17} />
                {scanned ? 'Rescan' : 'Scan text'}
              </Tool>
            </div>
            <div className="search">
              <Search size={17} />
              <input
                ref={p.input}
                value={p.query}
                onChange={(e) => p.setQuery(e.target.value)}
                placeholder="Search document"
                aria-label="Search document"
                spellCheck={false}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
              />
              {p.query ? (
                <button aria-label="Clear search" onClick={() => p.setQuery('')}>
                  <X size={16} />
                </button>
              ) : (
                <kbd aria-hidden="true">/</kbd>
              )}
            </div>
            {!searching ? (
              <div className="tabs" role="group" aria-label="Show redactions">
                <button aria-pressed={p.tab === 'detected'} onClick={() => p.setTab('detected')}>
                  Detected <span>{p.remaining}</span>
                </button>
                <button aria-pressed={textMode} onClick={() => p.setTab('text')}>
                  Page text
                </button>
                <button aria-pressed={marked} onClick={() => p.setTab('redacted')}>
                  Redacted <span>{p.marks.length}</span>
                </button>
              </div>
            ) : (
              <div className="search-info">
                <span>
                  {hits.length} unmarked {hits.length === 1 ? 'match' : 'matches'}
                </span>
                <button onClick={() => p.setQuery('')}>Done</button>
              </div>
            )}
          </div>
          {p.count > 1 && !marked && (
            <div className="coverage">
              <span>
                {p.count - p.missing} of {p.count} pages with text
              </span>
              {p.missing > 0 && <button onClick={() => p.scan('missing')}>Scan missing</button>}
            </div>
          )}
          {textMode && !unknown && (
            <div className="word-tools">
              <span>
                {wordCount}
                {p.page.ocr ? ' · OCR' : p.page.region ? ' · Area OCR' : ''}
              </span>
              <div role="group" aria-label="Text selection">
                <button
                  aria-pressed={p.granularity === 'lines'}
                  onClick={() => p.setGranularity('lines')}
                >
                  Lines
                </button>
                <button
                  aria-pressed={p.granularity === 'words'}
                  onClick={() => p.setGranularity('words')}
                >
                  Words
                </button>
              </div>
            </div>
          )}
          <div
            key={searching ? p.query : p.tab + '-' + p.index + p.granularity}
            className={'results ' + (textMode ? 'transcript' : '')}
          >
            {!marked && notice && <p className={p.page.ocr ? 'weak' : 'warning'}>{notice}</p>}
            {p.page.warnings.map((w) => (
              <p key={w} className="warning">
                {w}
              </p>
            ))}
            {textMode && weak > 0 && (
              <p className="weak">
                {weak} {weak === 1 ? 'word has' : 'words have'} low OCR confidence.{' '}
                <button onClick={() => p.scan('region')}>Scan an area</button>
              </p>
            )}
            {unknown && (hits.length > 0 || searching) && (
              <p className="warning">
                Page {p.index + 1} has no text layer. Use Scan text to find words in the image.
              </p>
            )}
            {hits.length === 0 ? (
              <div className="empty">
                <div className="empty-illustration">
                  <Icon size={25} />
                </div>
                <h3>{emptyTitle}</h3>
                <p>
                  {marked
                    ? 'Select a highlighted area or draw a box on the document.'
                    : searching
                      ? 'Try a different word or scan the page for text.'
                      : unknown
                        ? scanned
                          ? 'Try scanning just the text or drawing a box manually.'
                          : 'Use on-device OCR to read the image, or draw a box over private details.'
                        : textMode || covered
                          ? (left
                              ? left +
                                ' recognized ' +
                                (left === 1 ? 'word remains' : 'words remain') +
                                ' outside the boxes on this page. '
                              : '') + 'Check for missed names, photos, signatures and codes.'
                          : 'Inkveil found ' +
                            wordCount +
                            ' on page ' +
                            (p.index + 1) +
                            '. Review the words under Page text and check for anything it missed.'}
                </p>
                {!marked && !searching && (
                  <button
                    className="secondary"
                    onClick={
                      unknown
                        ? () => p.scan(scanned ? 'region' : 'page')
                        : covered || textMode
                          ? p.togglePreview
                          : () => p.setTab('text')
                    }
                  >
                    {unknown ? (
                      <>
                        <ScanText size={17} />
                        {scanned ? 'Scan an area' : 'Scan page'}
                      </>
                    ) : covered || textMode ? (
                      <>
                        <Eye size={17} />
                        Preview copy
                      </>
                    ) : (
                      <>
                        <TextCursorInput size={17} /> View page text
                      </>
                    )}
                  </button>
                )}
                {!marked && covered && !textMode && left > 0 && (
                  <button className="manual" onClick={() => p.setTab('text')}>
                    View page text
                  </button>
                )}
                {!marked && !covered && (
                  <button className="manual" onClick={p.draw}>
                    <SquareDashed size={16} />
                    Draw a box
                  </button>
                )}
              </div>
            ) : (
              <ul>
                {hits.slice(0, shown).map((item) => {
                  const id = keyOf(item)
                  const ItemIcon = icons[item.kind]
                  const descriptor = marked ? 'Page ' + (item.page + 1) : item.value
                  return (
                    <li
                      key={id}
                      className={p.hovered === id ? 'hover' : ''}
                      onMouseEnter={() => p.hover(id)}
                      onMouseLeave={() => p.hover('')}
                    >
                      <button
                        className="locate"
                        onClick={() => p.navigate(item)}
                        onFocus={() => p.hover(id)}
                        onBlur={() => p.hover('')}
                        title={'Locate on page ' + (item.page + 1)}
                      >
                        <span className="sr-only">Locate on page {item.page + 1} </span>
                        {textMode ? (
                          <span className="text-content" dir="auto">
                            {descriptor}
                          </span>
                        ) : (
                          <>
                            <span className="kind">
                              <ItemIcon size={18} />
                            </span>
                            <span className="entry">
                              <strong>{item.kind}</strong>
                              <span title={descriptor}>{descriptor}</span>
                            </span>
                          </>
                        )}
                      </button>
                      {p.count > 1 && !marked && !textMode && !descriptor.startsWith('Page ') && (
                        <span className="page-number">p. {item.page + 1}</span>
                      )}
                      <button
                        className="add"
                        aria-label={
                          marked
                            ? 'Remove ' + item.kind
                            : textMode
                              ? 'Redact ' + item.value
                              : 'Redact ' + item.kind
                        }
                        title={marked ? 'Remove redaction' : 'Redact this area'}
                        onClick={() => (marked ? p.remove(item) : p.add([item]))}
                      >
                        {marked ? <Trash2 size={16} /> : <Plus size={17} />}
                      </button>
                    </li>
                  )
                })}
                {hits.length > shown && (
                  <li>
                    <button className="more" onClick={() => setShown((n) => n + 100)}>
                      Show more
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>
          {hits.length > 0 && !marked && (
            <div className="bulk">
              <button className="primary block" onClick={() => p.add(hits)}>
                <EyeOff size={17} />
                Redact all {hits.length}
                {textMode
                  ? ' ' + noun + (hits.length === 1 ? '' : 's') + ' on page ' + (p.index + 1)
                  : searching
                    ? ' matches'
                    : ''}
              </button>
            </div>
          )}
          {marked && !!hits.length && (
            <div className="bulk">
              <button className="secondary block" onClick={p.togglePreview}>
                <Check size={17} />
                Review in preview
              </button>
              <button className="secondary block" style={{ marginTop: 8 }} onClick={p.clear}>
                <Trash2 size={16} />
                Clear all redactions
              </button>
            </div>
          )}
        </>
      )}
      <div className="panel-footer">
        <button onClick={p.info}>
          <ShieldCheck size={20} />
          <span>
            <strong>Processed on your device</strong>
            <small>Your files never leave your browser.</small>
          </span>
          <ChevronRight size={16} />
        </button>
      </div>
    </aside>
  )
}
