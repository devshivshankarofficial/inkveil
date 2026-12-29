import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Tool({
  label,
  shortcut,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; shortcut?: string }) {
  const hint = shortcut ? label + '  ·  ' + shortcut : label
  return (
    <button type="button" aria-label={label} data-tip={hint} {...props}>
      {children}
    </button>
  )
}

export function Dialog({
  title,
  children,
  onClose,
}: {
  title: string
  children: ReactNode
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal">
        <div className="modal-title">
          <h2 id="dialog-title">{title}</h2>
          <button aria-label="Close dialog" onClick={onClose}>
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function useBlob(blob?: Blob) {
  const ref = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const img = ref.current!
    img.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return ref
}
