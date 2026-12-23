import { X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, type ReactNode } from 'react'

/** نافذة من تحت. الـ dialog الأصلي بيتكفّل بحبس التركيز وزر Escape. */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode | ((close: () => void) => ReactNode)
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const id = useId()
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    // حتى ما تفتح الكيبورد لحالها
    heading.current?.focus()
    return () => d.close()
  }, [])

  const close = useCallback(() => {
    const d = ref.current
    if (!d || d.dataset.closing !== undefined) return
    d.dataset.closing = ''
    setTimeout(() => onCloseRef.current(), 160)
  }, [])

  return (
    <dialog
      ref={ref}
      className="sheet rounded-t-3xl bg-surface text-text"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => e.target === ref.current && close()}
    >
      <div className="px-5 pt-3 pb-[calc(var(--safe-b)+1.25rem)]">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 ref={heading} id={id} tabIndex={-1} className="text-xl font-bold">
            {title}
          </h2>
          <button type="button" className="icon-btn -me-2" onClick={close} aria-label="سكّر">
            <X size={22} />
          </button>
        </div>
        {typeof children === 'function' ? children(close) : children}
      </div>
    </dialog>
  )
}

export function ConfirmSheet({
  title,
  body,
  confirm,
  onConfirm,
  onClose,
}: {
  title: string
  body: string
  confirm: string
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      {(close) => (
        <>
          <p className="mb-5 text-soft">{body}</p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              className="btn border border-line"
              onClick={() => {
                onConfirm()
                close()
              }}
            >
              {confirm}
            </button>
            <button type="button" className="btn-primary" onClick={close}>
              لا، خليه
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}
