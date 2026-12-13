import type { Metadata } from 'next';
import { CONTACT_EMAIL, LegalPage } from '@/components/legal/LegalPage';
import s from './unsubscribe.module.css';

export const metadata: Metadata = { title: 'Unsubscribe | BoxCutter', robots: { index: false } };

type Search = Promise<{ [key: string]: string | string[] | undefined }>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

// A button instead of unsubscribing on page load, because mail scanners open every link in an email.
export default async function UnsubscribePage({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const es = one(q.lang) === 'es';
  const t = (en: string, spanish: string) => (es ? spanish : en);
  const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

  if (one(q.done)) {
    return (
      <LegalPage title={t('You’re off the list', 'Listo, ya no te escribimos')} dated={false}>
        <div className={s.panel}>
          <p className={s.lead}>{t('No more of these emails. Your account is still here, nothing else changes.',
            'No te llegan más de estos correos. Tu cuenta sigue aquí, lo demás queda igual.')}</p>
          <p className={s.note}>{t('Sign-in codes you ask for will still come, since that’s how you get in.',
            'Los códigos para entrar que tú pidas sí te llegan, porque así entras a tu cuenta.')}</p>
          <a href={es ? '/portal?lang=es' : '/portal'} className={s.back}>{t('Back to my portal', 'Volver a mi portal')}</a>
        </div>
      </LegalPage>
    );
  }

  const u = one(q.u);
  const token = one(q.t);
  if (one(q.broken) || !u || !token) {
    return (
      <LegalPage title={t('That link didn’t work', 'Ese enlace no funcionó')} dated={false}>
        <div className={s.panel}>
          <p className={s.lead}>{t('It may be old or cut off. No stress, we can do it by hand.', 'Puede que esté viejo o incompleto. No pasa nada, lo hacemos a mano.')}</p>
          <p className={s.note}>{t('Email ', 'Escribe a ')}{mail}{t(' and we’ll take you off the list.', ' y te quitamos de la lista.')}</p>
        </div>
      </LegalPage>
    );
  }

  return (
    <LegalPage title={t('Stop these emails?', '¿Dejar de recibir estos correos?')} dated={false}>
      <div className={s.panel}>
        <p className={s.lead}>{t('We send three short emails after you sign up, then stop on our own. This skips whatever’s left.',
          'Mandamos tres correos cortos después de que te registras y luego paramos solos. Esto salta los que falten.')}</p>
        <form method="post" action="/api/signup-emails/unsubscribe" className={s.form}>
          <input type="hidden" name="u" value={u} />
          <input type="hidden" name="t" value={token} />
          <input type="hidden" name="lang" value={es ? 'es' : 'en'} />
          <input type="hidden" name="fromPage" value="1" />
          <button type="submit" className={s.button}>{t('Stop these emails', 'Dejar de recibirlos')}</button>
        </form>
        <p className={s.note}>{t('Your account stays as it is. Sign-in codes still come when you ask for them.',
          'Tu cuenta se queda igual. Los códigos para entrar te siguen llegando cuando los pidas.')}</p>
      </div>
    </LegalPage>
  );
}
