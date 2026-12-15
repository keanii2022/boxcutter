'use client';

import { useState } from 'react';
import { Icon } from '../Icon';
import { Button, PageHeader } from '../ui';
import { useLang } from '@/lib/portal/lang';
import { inApp } from '../appOnly';
import type { ConnectResult } from '@/lib/jackWork/connect';
import styles from './Connected.module.css';

const RESULTS: ConnectResult[] = ['connected', 'denied', 'missing', 'expired', 'error'];

/**
 * Where Google sends an owner back after connecting Gmail. On an iPhone that can be Safari instead of the
 * home-screen app, so this page needs no sign-in: the connection is already saved on the server either way.
 */
export function Connected() {
  const { tx } = useLang();
  const [result] = useState<ConnectResult>(() => {
    const given = new URLSearchParams(window.location.search).get('gmail') as ConnectResult | null;
    return given && RESULTS.includes(given) ? given : 'error';
  });
  const [installed] = useState(inApp);
  const ok = result === 'connected';

  const copy: Record<ConnectResult, { title: string; sub: string }> = {
    connected: {
      title: tx('Gmail is connected', 'Gmail quedó conectado'),
      sub: tx('Jack starts reading new mail within 15 minutes. Every reply he writes waits in BoxCutter for your OK.', 'Jack empieza a leer el correo nuevo en unos 15 minutos. Cada respuesta que escriba espera tu OK en BoxCutter.'),
    },
    denied: {
      title: tx('Gmail isn’t connected', 'Gmail no quedó conectado'),
      sub: tx('You didn’t finish on Google’s page, so nothing changed. Try again whenever you’re ready.', 'No terminaste en la página de Google, así que nada cambió. Inténtalo cuando quieras.'),
    },
    missing: {
      title: tx('Jack needs both boxes', 'Jack necesita las dos casillas'),
      sub: tx('He reads new mail and sends only the replies you OK. Try again and leave both boxes checked on Google’s page.', 'Lee el correo nuevo y solo envía las respuestas que apruebes. Inténtalo otra vez y deja las dos casillas marcadas en la página de Google.'),
    },
    expired: {
      title: tx('That took too long', 'Eso tardó demasiado'),
      sub: tx('The link to Google timed out. Start again from your accounts.', 'El enlace a Google venció. Empieza otra vez desde tus cuentas.'),
    },
    error: {
      title: tx('Something went wrong', 'Algo salió mal'),
      sub: tx('Gmail didn’t connect. Try again in a minute; if it keeps happening, tell Keani.', 'Gmail no se conectó. Inténtalo en un minuto; si sigue pasando, avísale a Keani.'),
    },
  };

  return (
    <main className={`p-screen ${styles.screen}`}>
      <span className={styles.mark} data-ok={ok}><Icon name={ok ? 'check' : 'mail'} size={30} stroke={2.4} /></span>
      <PageHeader title={copy[result].title} sub={copy[result].sub} />
      {installed ? (
        <Button block onClick={() => window.location.replace('/portal/account/connect')}>{tx('Back to your accounts', 'Volver a tus cuentas')}</Button>
      ) : (
        <p className={`p-body-2 ${styles.note}`}>{tx('You can close this page and open BoxCutter from your home screen.', 'Puedes cerrar esta página y abrir BoxCutter desde tu pantalla de inicio.')}</p>
      )}
    </main>
  );
}
