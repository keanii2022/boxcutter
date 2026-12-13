import type { Metadata } from 'next';
import { CONTACT_EMAIL, LegalPage } from '@/components/legal/LegalPage';

export const metadata: Metadata = {
  title: 'Terms | BoxCutter',
  description: 'The short version of the rules for using boxcuttersf.com and the free tools.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms">
      <p>By using boxcuttersf.com, the free tools, Jack or the client portal, you agree to these terms.</p>

      <h2>The free tools</h2>
      <p>
        They&apos;re free and offered as-is. What they suggest (prices, wording, plans) is general info, not legal,
        tax or financial advice. You&apos;re in charge of what you send to your customers, so look it over first.
      </p>

      <h2>Jack</h2>
      <p>
        Jack&apos;s answers can be wrong or out of date. Prices and plans Jack talks through become real only once we
        confirm them with you in writing.
      </p>

      <h2>Play fair</h2>
      <p>
        Don&apos;t use the site to break the law, spam people, or try to overload or break it. We limit how much each
        person can use some features so they stay free for everyone, and we may block use that looks like abuse.
      </p>

      <h2>Your stuff and ours</h2>
      <p>
        What you make with the tools is yours. The BoxCutter name, look, characters and site are ours; please
        don&apos;t copy them.
      </p>

      <h2>Paid work</h2>
      <p>If you hire BoxCutter, the agreement we make for that work is what covers it.</p>

      <h2>Limits</h2>
      <p>
        We work hard to keep things running, but we can&apos;t promise the site will always be up or error-free. To
        the extent the law allows, BoxCutter isn&apos;t liable for indirect losses from using the site or free tools.
      </p>

      <h2>The rest</h2>
      <p>
        California law applies. We may update these terms and will change the date at the top when we do. Our{' '}
        <a href="/privacy">Privacy</a> page covers what we collect. Questions: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalPage>
  );
}
