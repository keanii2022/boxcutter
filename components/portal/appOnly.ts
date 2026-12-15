import { isStandalone } from './signin/device';

const BROWSER_PASS_KEY = 'bc-portal-browser';

/**
 * The portal only runs from the home-screen app. Local dev can't fake an installed app on a laptop,
 * so `?browser` (or `?admin`, for Keani's admin view) on any portal page lets a desktop browser in for the rest
 * of that tab. Never in production.
 */
export function inApp(): boolean {
  if (isStandalone()) return true;
  if (process.env.NODE_ENV === 'production') return false;
  try {
    const params = new URLSearchParams(location.search);
    if (params.has('browser') || params.has('admin')) sessionStorage.setItem(BROWSER_PASS_KEY, '1');
    return sessionStorage.getItem(BROWSER_PASS_KEY) === '1';
  } catch {
    return false;
  }
}

// Chrome's install event isn't in the DOM typings yet.
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// Chrome can fire this before the sign-in screen loads (it arrives via a client-side redirect from /portal),
// so every portal page catches it here, where the sign-in gate already loads this module.
let savedInstallPrompt: InstallPromptEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    savedInstallPrompt = e as InstallPromptEvent;
  });
}

export const savedInstallEvent = () => savedInstallPrompt;
export const forgetInstallEvent = () => { savedInstallPrompt = null; };
