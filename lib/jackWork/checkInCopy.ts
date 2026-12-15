// Jack's morning check-in email. Same look as the welcome emails (lib/server/signupEmailCopy.ts):
// light, tables and inline styles only, because mail apps strip most CSS and force-invert dark designs.
import { SITE } from '../server/signupEmailCopy.ts';
import type { JackChannel } from './types.ts';

export type CheckInLine =
  | { kind: 'lead' | 'reply' | 'write'; name: string }
  | { kind: 'reconnect'; account: JackChannel };

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export const MAX_LISTED = 8;

const ACCOUNT_NAMES: Record<JackChannel, string> = { gmail: 'Gmail', 'test-inbox': 'Test inbox' };

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Names come from whoever wrote in, so a long one can't take over the email.
const short = (name: string) => (name.length > 60 ? `${name.slice(0, 57)}...` : name);

const INK = '#08090b';
const BODY = '#2a2723';
const MUTED = '#7a7268';
const PAPER = '#f6f1ea';
const LINE = '#ebe3d8';
const ORANGE = '#ff9a3c';
const SANS = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;
const SERIF = `Georgia,'Times New Roman',serif`;

function row(line: CheckInLine, es: boolean): { name: string; line: string } {
  if (line.kind === 'reconnect') {
    return {
      name: ACCOUNT_NAMES[line.account],
      line: es ? 'Vuelve a iniciar sesión para que pueda seguir leyendo tu correo.' : 'Sign in again so I can keep reading your mail.',
    };
  }
  const said = {
    lead: es ? 'Cliente nuevo. La respuesta está lista, espera tu OK.' : 'New lead. The reply is ready for your OK.',
    reply: es ? 'Escribió. La respuesta está lista, espera tu OK.' : 'Wrote in. The reply is ready for your OK.',
    write: es ? 'Escribió. Esta te toca escribirla a ti.' : 'Wrote in. This one is yours to write.',
  }[line.kind];
  return { name: short(line.name), line: said };
}

export function checkInEmail(input: { language: 'en' | 'es'; firstName: string; lines: CheckInLine[]; unsubscribeUrl: string }): RenderedEmail {
  const es = input.language === 'es';
  const count = input.lines.length;
  const firstName = input.firstName.trim();
  const subject = es
    ? count === 1 ? '1 cosa te espera esta mañana' : `${count} cosas te esperan esta mañana`
    : count === 1 ? '1 thing needs you this morning' : `${count} things need you this morning`;
  const headline = es ? `Buenos días${firstName ? `, ${firstName}` : ''}.` : `Good morning${firstName ? `, ${firstName}` : ''}.`;
  const intro = es ? 'Esto es lo que te espera. Lo demás lo tengo yo.' : "Here's what's waiting on you. I've got the rest.";
  const rows = input.lines.slice(0, MAX_LISTED).map((line) => row(line, es));
  const more = count > MAX_LISTED ? (es ? `Y ${count - MAX_LISTED} más en tu escritorio.` : `And ${count - MAX_LISTED} more on your desk.`) : '';
  const portal = `${SITE}/portal${es ? '?lang=es' : ''}`;
  const open = es ? 'Abrir tu escritorio' : 'Open your desk';
  const why = es ? 'Te llega esto porque Jack trabaja para ti en BoxCutter.' : 'You’re getting this because Jack works for you at BoxCutter.';
  const stop = es ? 'Dejar de recibir estos correos' : 'Stop these emails';
  // Marketing mail needs a real postal address. It lives in a Vercel setting, not this public repo.
  const where = `BoxCutter · ${process.env.MAILING_ADDRESS?.trim() || 'San Francisco, CA'}`;

  const text = [
    headline,
    intro,
    rows.map((r) => `- ${r.name}: ${r.line}`).join('\n'),
    ...(more ? [more] : []),
    `${open}: ${portal}`,
    '— Jack',
    '---',
    why,
    `${stop}: ${input.unsubscribeUrl}`,
    where,
  ].join('\n\n');

  const p = (inner: string) => `<p style="margin:0 0 18px;font-family:${SANS};font-size:16px;line-height:26px;color:${BODY}">${inner}</p>`;
  const listRows = rows
    .map((r) => `<tr><td valign="top" style="padding:14px 0;border-top:1px solid ${LINE};font-family:${SANS};font-size:15px;line-height:22px"><strong style="color:${INK};font-weight:600">${escape(r.name)}</strong><br><span style="color:${MUTED}">${escape(r.line)}</span></td></tr>`)
    .join('\n');
  const html = `<!doctype html>
<html lang="${input.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${PAPER};-webkit-text-size-adjust:100%">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${PAPER}" style="background:${PAPER}"><tr><td align="center" style="padding:28px 14px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border:1px solid ${LINE};border-radius:16px">
<tr><td style="padding:36px 28px 10px">
<h1 style="margin:0 0 20px;font-family:${SERIF};font-size:28px;line-height:34px;font-weight:400;color:${INK}">${escape(headline)}</h1>
${p(escape(intro))}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px">${listRows}</table>
${more ? p(escape(more)) : ''}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 28px"><tr>
<td align="center" bgcolor="${ORANGE}" style="background:${ORANGE};border-radius:999px;mso-padding-alt:14px 26px">
<a href="${escape(portal)}" style="display:inline-block;padding:14px 26px;font-family:${SANS};font-size:16px;font-weight:600;line-height:20px;color:${INK};text-decoration:none;border-radius:999px">${escape(open)}&nbsp;&rarr;</a>
</td></tr></table>
${p('&mdash; Jack')}
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px"><tr>
<td style="padding:20px 8px 0;font-family:${SANS};font-size:12px;line-height:19px;color:${MUTED}">
${escape(why)} <a href="${escape(input.unsubscribeUrl)}" style="color:${MUTED};text-decoration:underline">${escape(stop)}</a>.<br>${escape(where)}
</td></tr></table>
</td></tr></table>
</body>
</html>`;

  return { subject, html, text };
}
