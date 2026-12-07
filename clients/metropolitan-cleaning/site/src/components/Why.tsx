import { useEffect, useRef, useState } from 'react'
import { reasons } from '../content'
import { prefersReducedMotion, useOnScreen } from '../hooks'

const ROLL_MS = 3400

// Four reasons in the space of one line: they roll past one at a time, and the bars under them jump to any one.
export default function Why() {
  const ref = useRef<HTMLDivElement>(null)
  const onScreen = useOnScreen(ref)
  const [at, setAt] = useState(0)
  const [from, setFrom] = useState<number | null>(null)
  const [held, setHeld] = useState(false)
  const still = prefersReducedMotion()
  const rolling = onScreen && !held && !still

  const go = (next: number) => {
    setFrom(at)
    setAt(next)
  }

  useEffect(() => {
    if (!rolling) return
    const id = window.setTimeout(() => {
      setFrom(at)
      setAt((at + 1) % reasons.length)
    }, ROLL_MS)
    return () => window.clearTimeout(id)
  }, [rolling, at])

  return (
    <div
      ref={ref}
      className="why reveal"
      data-rolling={rolling ? '' : undefined}
      style={{ ['--roll' as string]: `${ROLL_MS}ms` }}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <h2 className="eyebrow">Why Metropolitan</h2>
      <ul className="why-roll">
        {reasons.map((r, i) => (
          <li key={r.lead} className={i === at ? 'on' : i === from ? 'out' : undefined}>
            <b>{r.lead}</b> {r.rest}
          </li>
        ))}
      </ul>
      <div className="why-pips">
        {reasons.map((r, i) => (
          <button key={r.lead} type="button" className={i === at ? 'on' : i < at ? 'done' : undefined} data-sound="none" aria-label={`${r.lead} ${r.rest}`} aria-current={i === at} onClick={() => go(i)}>
            <i />
          </button>
        ))}
      </div>
    </div>
  )
}
