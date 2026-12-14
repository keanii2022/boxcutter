/** Where a visitor opened /portal/sign-in from, which decides how we get BoxCutter onto their home screen. */
export type InstallMode = 'app' | 'ios-safari' | 'ios-other' | 'in-app' | 'android' | 'desktop';

export interface DeviceInfo {
  ua: string;
  standalone: boolean;
  maxTouchPoints: number;
  coarsePointer: boolean;
}

// Social and mail app browsers: their webviews have no "Add to Home Screen".
// "; wv)" is Android's own webview marker, which catches the ones not named here.
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|Messenger|musical_ly|TikTok|Bytedance|Snapchat|LinkedInApp|GSA\/|\bLine\/|MicroMessenger|Twitter|; wv\)/i;

// Plain Safari ends "Version/x [Mobile/y] Safari/z". Chrome, Firefox, Edge, DuckDuckGo, Opera and the rest add their
// own token or drop Version/, and add to the home screen from their own Share menu instead (iOS 16.4+).
const IOS_SAFARI = /Version\/[\d.]+ (?:Mobile\/\w+ )?Safari\/[\d.]+$/;

/** iPadOS reports itself as a Mac; the touch points give it away. */
export function isIpad(ua: string, maxTouchPoints: number) {
  return /iPad/.test(ua) || (ua.includes('Macintosh') && maxTouchPoints > 1);
}

export function installMode({ ua, standalone, maxTouchPoints, coarsePointer }: DeviceInfo): InstallMode {
  if (standalone) return 'app';
  if (IN_APP.test(ua)) return 'in-app';

  if (/iPhone|iPod/.test(ua) || isIpad(ua, maxTouchPoints)) {
    // Every real iOS browser keeps the "Safari/" token; a webview we didn't name above drops it.
    if (!ua.includes('Safari/')) return 'in-app';
    return IOS_SAFARI.test(ua.trim()) ? 'ios-safari' : 'ios-other';
  }

  if (/Android/.test(ua)) return 'android';
  // A touch-first device we can't name is more likely a tablet than a desk: browser-menu steps beat a QR code.
  if (coarsePointer && maxTouchPoints > 0 && !/Windows|Macintosh|CrOS/.test(ua)) return 'android';
  return 'desktop';
}

/** The sign-in link to hand to another browser or phone: keeps invite/lang, drops a spent Google `code` or `error`. */
export function signInLink(origin: string, search: string) {
  const params = new URLSearchParams(search);
  for (const key of [...params.keys()]) {
    if (key.startsWith('code') || key.startsWith('error')) params.delete(key);
  }
  const query = params.toString();
  return `${origin}/portal/sign-in${query ? `?${query}` : ''}`;
}
