import type { Metadata } from 'next';
import { CONTACT_EMAIL, LegalPage } from '@/components/legal/LegalPage';

export const metadata: Metadata = {
  title: 'Privacy | BoxCutter',
  description: 'What BoxCutter collects, why, who helps run the site, and how to get your info deleted.',
  alternates: { canonical: '/privacy' },
};

const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy">
      <p>
        BoxCutter is a small business in San Francisco. This page says, in plain words, what we collect when you use
        boxcuttersf.com, why, and who helps us run it. We don&apos;t sell your info, and we don&apos;t use ad trackers.
      </p>

      <h2>Signing into the portal</h2>
      <p>
        The client portal lets you sign in with Google or with a link sent to your email. Sign-in runs through{' '}
        <strong>Supabase</strong>, which stores your account for us.
      </p>
      <ul>
        <li>With email, we get your email address.</li>
        <li>With Google, we get your name, email address and profile picture from your Google account. Nothing else: we can&apos;t see your Gmail, Drive, contacts or anything in your Google account.</li>
      </ul>
      <p>
        We use this only to sign you in and to know who you are in the portal. BoxCutter&apos;s use of information
        received from Google APIs follows the{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener noreferrer">Google API Services User Data Policy</a>,
        including the Limited Use requirements.
      </p>

      <h2>Emails from us</h2>
      <p>
        When you make an account, we send three emails and then stop: a welcome right away, one tip three days later,
        and a short check-in from Keani about ten days in. They go out through Resend. Every one has a link to stop the
        rest, and replying reaches a real person. Sign-in codes you ask for still come either way.
      </p>

      <h2>Talking to Jack</h2>
      <p>
        Jack is the chat on the home page. What you type to Jack is sent to <strong>Anthropic</strong>, the company
        whose service writes Jack&apos;s replies, so Jack can answer you. Anthropic doesn&apos;t use it to train its
        models.
      </p>
      <p>
        When you finish with Jack (you book, or you leave the page), the plan you built together, the chat, and any
        name, business, email or phone number you gave are emailed to BoxCutter so we can follow up with you. That
        email is sent through <strong>Resend</strong>. We keep these emails only as long as we need them to work with
        you.
      </p>
      <p>
        Your browser remembers a random chat number for the day so a refresh doesn&apos;t lose your conversation. To
        keep the chat from being flooded, we count messages per internet address (IP) for the day; those counts
        aren&apos;t kept after that.
      </p>

      <h2>The free tools</h2>
      <p>
        The free tools at <a href="/tools">/tools</a> (quotes, review cards, replies, idea pricing) need no sign-up.
        What you make is saved <strong>only in your browser, on this device</strong>. We don&apos;t receive it, except for the two extras below.
        Clearing your browser data, using a private window, or switching devices or browsers erases it.
      </p>
      <p>
        Two extras need a free account: the idea starter&apos;s full plan and the reply helper&apos;s read of a
        customer&apos;s message. When you use them, what you type (your idea, or the message you paste) is sent to{' '}
        <strong>Anthropic</strong> to write the result, and we keep a count of how often your account and internet
        address use them, so they stay free. A quick bot check from <strong>Cloudflare</strong> (Turnstile) runs
        first to keep automated abuse out.
      </p>
      <p>
        If you send a quote link to a customer, the quote&apos;s details are packed into the link itself, so anyone
        who has the link can see that quote.
      </p>

      <h2>Hosting</h2>
      <p>
        The site is hosted on <strong>Vercel</strong>. Like any website, its servers see basic request info (your
        internet address, browser type, the page you asked for) to deliver pages and keep the site safe and running.
      </p>

      <h2>Cookies and browser storage</h2>
      <p>
        No ad or tracking cookies. The site uses your browser&apos;s storage for things that make it work: keeping you
        signed into the portal, your free tools work, your language, and whether sound is on.
      </p>

      <h2>Who we share it with</h2>
      <p>
        Only the services above (Supabase, Resend, Anthropic, Cloudflare, Vercel, and Google if you choose Google sign-in), and
        only to run the site. We&apos;d share info if the law requires it. We never sell it.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask what we have about you, ask us to fix it, or ask us to delete it, including your portal account.
        Email {mail} and we&apos;ll take care of it. You can also clear the free tools&apos; saved work any time by
        clearing your browser data for this site.
      </p>

      <h2>Kids</h2>
      <p>The site is for businesses and isn&apos;t meant for anyone under 13.</p>

      <h2>Changes</h2>
      <p>If this page changes, we&apos;ll update the date at the top. Big changes will be easy to spot here.</p>

      <h2>Questions</h2>
      <p>Email {mail}.</p>
    </LegalPage>
  );
}
