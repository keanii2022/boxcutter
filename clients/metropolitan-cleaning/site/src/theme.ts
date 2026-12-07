// Which look the page wears. Left alone it follows the sky over San Francisco (sky.ts): light by
// day, a warm dusk look around sunrise and sunset, dark at night. The switch in the top bar
// overrides that, and the choice holds until the sky next changes, then the page follows the sky again.
import { useSyncExternalStore } from 'react'
import { sky, type Phase } from './sky'

export type Theme = 'light' | 'dusk' | 'dark'
/** What the visitor asked for with the switch: the bright look for this hour, or dark. */
type Choice = 'bright' | 'dark'
type Held = { choice: Choice; until: number }

const KEY = 'mcc-look'
// Browser chrome colour per theme (the strip around the page on phones).
const CHROME: Record<Theme, string> = { light: '#ffffff', dusk: '#ffe6d2', dark: '#000000' }
const listeners = new Set<() => void>()

// ?sky=day|dusk|night holds the page on one look, for showing someone or for screenshots.
const preview: Phase | null = (() => {
  const v = new URLSearchParams(location.search).get('sky')
  return v === 'day' || v === 'dusk' || v === 'night' ? v : null
})()
// While previewing, the switch is remembered for this tab only, so it never leaks into real visits.
const store = () => (preview ? sessionStorage : localStorage)
let memory: Held | null = null
let timer = 0

function held(now: number): Choice | null {
  try {
    const saved = JSON.parse(store().getItem(KEY) ?? 'null') as Held | null
    if (saved && (saved.choice === 'bright' || saved.choice === 'dark') && now < saved.until) return saved.choice
  } catch {
    /* private mode or a damaged value: fall through to this visit's memory */
  }
  return memory && now < memory.until ? memory.choice : null
}

export function themeFor(phase: Phase, choice: Choice | null): Theme {
  if (choice === 'dark') return 'dark'
  const bright: Theme = phase === 'dusk' ? 'dusk' : 'light'
  if (choice === 'bright') return bright
  return phase === 'night' ? 'dark' : bright
}

function read(): Theme {
  const t = document.documentElement.dataset.theme
  return t === 'dark' || t === 'dusk' ? t : 'light'
}

function apply() {
  const now = Date.now()
  const real = sky(new Date(now))
  const theme = themeFor(preview ?? real.phase, held(now))
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', CHROME[theme])
  listeners.forEach((fn) => fn())
  // Change over on the minute the sky does, even if the page has been open for hours.
  window.clearTimeout(timer)
  timer = window.setTimeout(apply, Math.min(real.next - now + 1000, 2147483647))
}

/** Call once at startup. */
export function initTheme() {
  apply()
  // Timers sleep in background tabs, so check again whenever the page comes back.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) apply()
  })
}

/** The switch: dark, or back to the bright look for this hour. Holds until the sky next changes. */
export function toggleTheme() {
  memory = { choice: read() === 'dark' ? 'bright' : 'dark', until: preview ? Date.now() + 86400000 : sky().next }
  try {
    store().setItem(KEY, JSON.stringify(memory))
  } catch {
    /* private mode: the switch still works for this visit */
  }
  apply()
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    read,
    () => 'light',
  )
}

// Service art is rendered twice in Blender: on black for dark, on a clear background for the bright looks.
export function themedArt(path: string, theme: Theme): string {
  return theme === 'dark' ? path : path.replace(/\.webp$/, '-light.webp')
}
