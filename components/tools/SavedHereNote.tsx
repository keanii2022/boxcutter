'use client';

// A quiet line under the free tools: their work lives only in this browser (bc-tools-v1), so they can
// download a copy and restore it on another device or after clearing the browser.
import { useRef, type ChangeEvent } from 'react';
import { useToast } from '@/components/portal/ui';
import { useLang } from '@/lib/portal/lang';
import { usePortal } from '@/lib/portal/store';
import { blankToolsState } from '@/lib/portal/tools/publicTools';
import type { PortalState } from '@/lib/portal/types';
import styles from './SavedHereNote.module.css';

/** True once the visitor has saved something of their own in a tool. */
export function hasSavedWork(state: PortalState): boolean {
  const saved = state.freeTools;
  if (!saved) return false;
  const idea = saved.idea;
  return Boolean(
    saved.quotes?.length ||
      saved.quoteItems?.length ||
      saved.quotePhone ||
      saved.reviewCard ||
      saved.replies ||
      (idea && (idea.hours || idea.costs || idea.pay)),
  );
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reads a downloaded copy back in, or null if the file isn't one. Missing parts come from a blank state. */
export function readBackup(text: string): PortalState | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(parsed) || parsed.version !== 1) return null;
  if (parsed.freeTools !== undefined && !isObject(parsed.freeTools)) return null;
  const tools = (parsed.freeTools ?? {}) as Record<string, unknown>;
  if (tools.quotes !== undefined && !Array.isArray(tools.quotes)) return null;
  if (tools.quoteItems !== undefined && !Array.isArray(tools.quoteItems)) return null;
  for (const list of ['drafts', 'activity', 'chat', 'history'] as const) {
    if (parsed[list] !== undefined && !Array.isArray(parsed[list])) return null;
  }
  return { ...blankToolsState(), ...(parsed as Partial<PortalState>), version: 1 };
}

export function SavedHereNote({
  onHub,
  accountKeepsIt = false,
}: {
  onHub: boolean;
  /** Turn on only once accounts save to a server; until then an account would not keep anything. */
  accountKeepsIt?: boolean;
}) {
  const { state, update } = usePortal();
  const { tx } = useLang();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const saved = hasSavedWork(state);

  // Nothing to warn about yet; the hub still offers a restore for someone arriving on a new device.
  if (!saved && !onHub) return null;

  const download = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `boxcutter-tools-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const restore = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const restored = readBackup(await file.text());
    if (!restored) {
      toast(tx("That file isn't a BoxCutter copy.", 'Ese archivo no es una copia de BoxCutter.'));
      return;
    }
    if (saved && !confirm(tx('Replace what is saved here with this copy?', '¿Reemplazar lo guardado aquí con esta copia?'))) return;
    update(() => restored);
    toast(tx('Your copy is back.', 'Tu copia está de vuelta.'));
  };

  const restoreButton = (label: string) => (
    <>
      <button type="button" className={styles.action} onClick={() => fileInput.current?.click()}>{label}</button>
      <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={restore} />
    </>
  );

  if (!saved) {
    return <p className={styles.note}>{restoreButton(tx('Have a saved copy? Restore it', '¿Tienes una copia? Restáurala'))}</p>;
  }

  return (
    <p className={styles.note}>
      {tx(
        'Saved in this browser on this device only. Clearing your browser or switching devices erases it.',
        'Guardado solo en este navegador y este dispositivo. Si borras el navegador o cambias de dispositivo, se pierde.',
      )}
      {accountKeepsIt && (
        <>
          {' '}
          <a href="/portal/sign-in" className={styles.action}>{tx('Make a free account to keep it.', 'Crea una cuenta gratis para guardarlo.')}</a>
        </>
      )}
      <span className={styles.actions}>
        <button type="button" className={styles.action} onClick={download}>{tx('Download a copy', 'Descargar una copia')}</button>
        <span aria-hidden="true">·</span>
        {restoreButton(tx('Restore from a copy', 'Restaurar desde una copia'))}
      </span>
    </p>
  );
}
