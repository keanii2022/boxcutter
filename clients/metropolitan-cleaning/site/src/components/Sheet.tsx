import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { CloseIcon } from './Icons'

type Props = {
  open: boolean
  // plain: skip the card morph (a swipe-down has already moved the sheet).
  onClose: (plain?: boolean) => void
  title: string
  sub?: string
  id: string
  wide?: boolean
  // Chat needs the sheet glued to the visible area while the phone keyboard is up.
  pinToKeyboard?: boolean
  children: ReactNode
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

export default function Sheet({ open, onClose, title, sub, id, wide, pinToKeyboard, children }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)

  // Remember what had focus, move focus in, give it back on close.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open) {
      returnTo.current = document.activeElement as HTMLElement | null
      const t = window.setTimeout(() => el.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true }), 60)
      return () => window.clearTimeout(t)
    }
    returnTo.current?.focus({ preventScroll: true })
    returnTo.current = null
  }, [open])

  useEffect(() => {
    if (!open) return
    const el = ref.current
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key !== 'Tab' || !el) return
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null)
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => {
    const el = ref.current
    const vv = window.visualViewport
    if (!open || !pinToKeyboard || !el || !vv) return
    const pin = () => {
      // A zoomed page also shrinks the visual viewport; only the keyboard should move the sheet.
      if (vv.scale > 1.01 || window.innerWidth >= 900) {
        el.style.height = ''
        el.style.top = ''
        return
      }
      el.style.height = `${vv.height}px`
      el.style.top = `${vv.offsetTop}px`
    }
    pin()
    vv.addEventListener('resize', pin)
    vv.addEventListener('scroll', pin)
    return () => {
      vv.removeEventListener('resize', pin)
      vv.removeEventListener('scroll', pin)
      el.style.height = ''
      el.style.top = ''
    }
  }, [open, pinToKeyboard])

  // Swipe the header down to dismiss (phones).
  const drag = useRef<{ y: number; t: number } | null>(null)
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' || window.innerWidth >= 900) return
    if ((e.target as HTMLElement).closest('button, a')) return
    drag.current = { y: e.clientY, t: e.timeStamp }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!drag.current || !el) return
    const dy = Math.max(0, e.clientY - drag.current.y)
    el.style.transition = 'none'
    el.style.transform = `translateY(${dy}px)`
  }
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!drag.current || !el) return
    const dy = e.clientY - drag.current.y
    const speed = dy / Math.max(1, e.timeStamp - drag.current.t)
    drag.current = null
    el.style.transition = ''
    el.style.transform = ''
    if (dy > 120 || (dy > 40 && speed > 0.6)) onClose(true)
  }

  return (
    <>
      <div className={`scrim ${open ? 'open' : ''}`} onClick={() => onClose()} aria-hidden="true" />
      <div
        ref={ref}
        className={`sheet ${wide ? 'sheet-wide' : ''} ${open ? 'open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-hidden={!open}
        inert={!open}
      >
        <div
          className="sheet-head touch-none select-none md:touch-auto"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <div className="min-w-0 flex-1">
            <h2 id={`${id}-title`} className="m-0 truncate text-[17px] font-semibold leading-tight">
              {title}
            </h2>
            {sub && <p className="m-0 text-[13px] leading-tight text-[color:var(--ink-3)]">{sub}</p>}
          </div>
          <button className="icon-btn glass" onClick={() => onClose()} aria-label="Close">
            <CloseIcon size={18} />
          </button>
        </div>
        {children}
      </div>
    </>
  )
}
