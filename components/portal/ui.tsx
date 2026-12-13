'use client';

// Shared building blocks for every portal screen. Styles are in app/portal/portal.css (p-* classes).
import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import type { IconName } from '@/lib/portal/types';
import { localeOf } from '@/lib/portal/lang';
import { uiSfx } from './desk/shelf/sfx';

/** A short buzz on phones that support it (Android); iPhone Safari ignores it. */
export function haptic(ms = 8) {
  try { navigator.vibrate?.(ms); } catch {}
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  variant = 'primary', block, small, icon, children, className = '', onClick, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; block?: boolean; small?: boolean; icon?: IconName }) {
  return (
    <button
      type="button"
      className={`p-btn p-btn--${variant}${block ? ' p-btn--block' : ''}${small ? ' p-btn--s' : ''} ${className}`}
      onClick={(e) => { haptic(); onClick?.(e); }}
      {...rest}
    >
      {icon && <Icon name={icon} size={small ? 17 : 19} />}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, onClick, className = '' }: { icon: IconName; label: string; onClick?: () => void; className?: string }) {
  return (
    <button type="button" className={`p-icon-btn ${className}`} aria-label={label} onClick={() => { haptic(); onClick?.(); }}>
      <Icon name={icon} size={20} />
    </button>
  );
}

export function PickTile({ icon, label, line, picked, onToggle }: { icon: IconName; label: string; line?: string; picked: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="p-pick" aria-pressed={picked} onClick={() => { haptic(10); onToggle(); }}>
      <span className="p-pick-icon"><Icon name={icon} size={26} /></span>
      <span className="p-pick-label">{label}</span>
      {line && <span className="p-pick-line">{line}</span>}
      <span className="p-pick-check">{picked && <Icon name="check" size={14} stroke={2.4} />}</span>
    </button>
  );
}

export function Chip({ picked, onClick, children }: { picked?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="p-chip" aria-pressed={picked ?? false} onClick={() => { haptic(); onClick(); }}>
      {children}
    </button>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className="p-switch" onClick={() => { haptic(12); onChange(!on); }} />
  );
}

export function PageHeader({ eyebrow, title, sub, children }: { eyebrow?: string; title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="p-page-header">
      {eyebrow && <span className="p-eyebrow">{eyebrow}</span>}
      <h1 className="p-title">{title}</h1>
      {sub && <p className="p-body-2">{sub}</p>}
      {children}
    </header>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="p-section">
      <div className="p-section-head">
        <h2 className="p-section-title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A tappable list row. Pass href to navigate, onClick to act, neither for a static row. */
export function Row({ icon, title, sub, end, href, onClick, chevron }: { icon?: IconName; title: ReactNode; sub?: ReactNode; end?: ReactNode; href?: string; onClick?: () => void; chevron?: boolean }) {
  const inner = (
    <>
      {icon && <span className="p-row-icon"><Icon name={icon} size={19} /></span>}
      <span className="p-row-main">
        <span className="p-row-title">{title}</span>
        {sub && <span className="p-row-sub">{sub}</span>}
      </span>
      {(end || chevron || href) && (
        <span className="p-row-end">
          {end}
          {(chevron || href) && <Icon name="chevronRight" size={17} />}
        </span>
      )}
    </>
  );
  if (href) return <Link className="p-row" href={href} onClick={() => haptic()}>{inner}</Link>;
  if (onClick) return <button type="button" className="p-row" onClick={() => { haptic(); onClick(); }}>{inner}</button>;
  return <div className="p-row">{inner}</div>;
}

/** Bottom sheet: slides up, drag the top down or tap outside to close. */
export function Sheet({ open, onClose, title, children, label }: { open: boolean; onClose: () => void; title?: string; label?: string; children: ReactNode }) {
  const [shown, setShown] = useState(open);
  // Opening mounts it right away; closing keeps it mounted for the slide-down, then unmounts.
  if (open && !shown) setShown(true);
  const mounted = shown;
  const closing = shown && !open;
  const sheetRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const drag = useRef<{ y: number; dy: number } | null>(null);

  useEffect(() => {
    if (open) uiSfx.sheetUp();
    else if (wasOpenRef.current) uiSfx.sheetDown();
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(() => setShown(false), 300);
    return () => clearTimeout(t);
  }, [closing]);

  useEffect(() => {
    if (!mounted) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheetRef.current?.focus();
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [mounted, onClose]);

  if (!mounted) return null;

  const onPointerDown = (e: React.PointerEvent) => {
    if ((sheetRef.current?.scrollTop ?? 0) > 0) return;
    drag.current = { y: e.clientY, dy: 0 };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current || !sheetRef.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.y);
    sheetRef.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const onPointerUp = () => {
    if (!drag.current || !sheetRef.current) return;
    const { dy } = drag.current;
    drag.current = null;
    sheetRef.current.style.transform = '';
    if (dy > 110) onClose();
  };

  // Portaled to the app root so a sheet opened inside a screen still sits above the tab bar.
  return createPortal(
    <>
      <div className="p-sheet-backdrop" data-closing={closing} onClick={onClose} />
      <div
        ref={sheetRef}
        className="p-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={label ?? title}
        tabIndex={-1}
        data-closing={closing}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="p-sheet-grabber" />
        {title && <h2 className="p-sheet-title">{title}</h2>}
        {children}
      </div>
    </>,
    document.querySelector('.p-app') ?? document.body,
  );
}

// ---------- Toasts ----------
interface Toast { id: number; text: string; action?: { label: string; run: () => void } }
const ToastContext = createContext<(text: string, action?: Toast['action']) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback((text: string, action?: Toast['action']) => {
    clearTimeout(timer.current);
    setToast({ id: Date.now(), text, action });
    uiSfx.done();
    timer.current = setTimeout(() => setToast(null), action ? 4500 : 2600);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div key={toast.id} className="p-toast" role="status">
          <span>{toast.text}</span>
          {toast.action && (
            <button type="button" onClick={() => { toast.action!.run(); setToast(null); }}>{toast.action.label}</button>
          )}
        </div>
      )}
    </ToastContext.Provider>
  );
}

/** toast('Approved', { label: 'Undo', run: () => ... }) */
export const useToast = () => useContext(ToastContext);

/** "7:31 AM" for today, "Tue" this week, else "Dec 3". */
export function timeLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const locale = localeOf();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  if (now.getTime() - d.getTime() < 6 * 86_400_000) return d.toLocaleDateString(locale, { weekday: 'short' });
  return d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}
