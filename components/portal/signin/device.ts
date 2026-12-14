// Browser checks shared by the Home Screen and notification prompts. Only call these in the browser;
// the portal renders nothing on the server, so its screens never run them there.

import { installMode, type InstallMode } from '@/lib/portal/installMode';

export function isIos() {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; the touch points give it away.
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function currentInstallMode(): InstallMode {
  return installMode({
    ua: navigator.userAgent,
    standalone: isStandalone(),
    maxTouchPoints: navigator.maxTouchPoints,
    coarsePointer: matchMedia('(pointer: coarse)').matches,
  });
}

export function readFlag(key: string) {
  try { return localStorage.getItem(key) === '1'; } catch { return false; }
}

export function saveFlag(key: string) {
  try { localStorage.setItem(key, '1'); } catch {}
}
