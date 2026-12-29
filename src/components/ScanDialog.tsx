import { useState } from 'react'
import { FileScan, SquareDashed, Files, FileSearch, Languages } from 'lucide-react'
import type { Scope, Language } from '../core/ocr.ts'
import { Dialog } from './controls.tsx'

type Props = {
  initial: Scope
  index: number
  count: number
  missing: number
  language: Language
  onClose: () => void
  onScan: (scope: Scope, language: Language) => void
}
export function ScanDialog({ initial, index, count, missing, onClose, onScan, language }: Props) {
  const [scope, setScope] = useState(initial)
  const [lang, setLang] = useState(language)
  const choices = [
    {
      id: 'page',
      title: 'This page',
      sub: 'Read the full image on page ' + (index + 1),
      icon: FileScan,
    },
    {
      id: 'region',
      title: 'Select an area',
      sub: 'Enlarge a speech bubble, table or small print',
      icon: SquareDashed,
    },
    {
      id: 'missing',
      title: 'Pages without text',
      sub: 'Read ' + missing + ' image-only ' + (missing === 1 ? 'page' : 'pages'),
      icon: FileSearch,
    },
    {
      id: 'all',
      title: 'All pages',
      sub: 'Check images and text on all ' + count + ' pages',
      icon: Files,
    },
  ] as const
  return (
    <Dialog title="Scan text" onClose={onClose}>
      <p>Read text from images on this device. Existing PDF text and redaction boxes stay in place.</p>
      <fieldset className="scan-choices">
        <legend className="sr-only">Scan range</legend>
        {choices
          .filter((c) => (c.id === 'missing' ? missing > 0 && count > 1 : c.id !== 'all' || count > 1))
          .map(({ id, title, sub, icon: Icon }) => (
            <label key={id} className={scope === id ? 'active' : ''}>
              <Icon size={20} />
              <span>
                <strong>{title}</strong>
                {sub}
              </span>
              <input type="radio" name="scope" checked={scope === id} onChange={() => setScope(id)} />
            </label>
          ))}
      </fieldset>
      <label className="lang">
        <Languages size={17} />
        Text language
        <select value={lang} onChange={(e) => setLang(e.target.value as Language)}>
          <option value="eng">English</option>
          <option value="hin">हिन्दी + English</option>
        </select>
      </label>
      <div className="modal-actions">
        <button className="secondary" onClick={onClose}>
          Cancel
        </button>
        <button className="dark" onClick={() => onScan(scope, lang)}>
          {scope === 'region'
            ? 'Choose area'
            : scope === 'page'
              ? 'Scan page'
              : scope === 'missing'
                ? 'Scan missing pages'
                : 'Scan all pages'}
        </button>
      </div>
    </Dialog>
  )
}
