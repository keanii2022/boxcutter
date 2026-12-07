import { flushSync } from 'react-dom'
import { prefersReducedMotion } from './hooks'

type MorphDocument = Document & { startViewTransition?: (update: () => void) => { finished: Promise<void> } }

let running = 0

// Runs a state change as a view transition: an element that carries the same
// view-transition-name before and after (card art, then sheet art) grows from one into the other.
// Browsers without it, and visitors who asked for less motion, get the plain change.
// closing: lets the styles keep the big picture on screen until the shrink is nearly done.
export function withMorph(change: () => void, closing = false) {
  const doc = document as MorphDocument
  if (!doc.startViewTransition || prefersReducedMotion()) return change()
  const root = document.documentElement
  running++
  root.classList.add('morphing')
  root.classList.toggle('morph-close', closing)
  const done = () => {
    if (--running === 0) root.classList.remove('morphing')
  }
  doc.startViewTransition(() => flushSync(change)).finished.then(done, done)
}
