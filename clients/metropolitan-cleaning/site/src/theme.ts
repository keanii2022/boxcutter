import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

const KEY = 'mcc-theme'
// Browser chrome colour per theme (the strip around the page on phones).
const CHROME: Record<Theme, string> = { light: '#ffffff', dark: '#000000' }
const listeners = new Set<() => void>()

function read(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', CHROME[theme])
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    /* private mode: the switch still works for this visit */
  }
  listeners.forEach((fn) => fn())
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

// Service art is rendered twice in Blender: on black for dark, on a clear background for light.
export function themedArt(path: string, theme: Theme): string {
  return theme === 'light' ? path.replace(/\.webp$/, '-light.webp') : path
}
