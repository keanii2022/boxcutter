// The three emails a new account gets: a welcome right away, one useful tip on day 3, and a short
// check-in from Keani on day 10. Then nothing.
//
// Mail apps strip or ignore most CSS, so everything is tables and inline styles. The design is light
// on purpose: Gmail on iOS/Android and Outlook force-invert colors in dark mode, and a dark email gets
// flipped into a washed-out light one there. A light email inverts cleanly, and clients that honor
// color-scheme (Apple Mail, Outlook for Mac, Outlook.com) get a hand-tuned brand dark from the <style> block.

export type SignupEmailKind = 'welcome' | 'tip' | 'checkin';
export type EmailLang = 'en' | 'es';

export const SITE = 'https://boxcuttersf.com';

type ListItem = { name?: string; line: string; href?: string };
type Copy = {
  subject: string;
  preview: string;
  eyebrow?: string;
  headline?: string;
  paragraphs: string[];
  button?: { label: string; href: string };
  list?: { title?: string; numbered: boolean; items: ListItem[] };
  closing?: string[];
  signoff: string;
  personal?: boolean;
};

function copyOf(kind: SignupEmailKind, lang: EmailLang, firstName: string): Copy {
  const es = lang === 'es';
  const hey = firstName ? (es ? `Hola, ${firstName}:` : `Hey ${firstName},`) : (es ? 'Hola:' : 'Hey there,');
  const q = (path: string) => `${SITE}${path}${es ? '?lang=es' : ''}`;

  if (kind === 'welcome') {
    return es
      ? {
          subject: 'Ya estás dentro. Tu portal está listo.',
          preview: 'Clientes nuevos, cotizaciones, publicaciones y reseñas en un solo lugar. Jack está en el escritorio.',
          eyebrow: 'Ya estás dentro',
          headline: 'Tu portal está listo.',
          paragraphs: [
            hey,
            'Aquí vive lo que te come el tiempo: clientes nuevos, cotizaciones, publicaciones y reseñas. Jack está en el escritorio para ayudarte con eso.',
          ],
          button: { label: 'Abrir mi portal', href: q('/portal') },
          list: {
            title: '¿Hoy solo necesitas una cosa? Estas son gratis.',
            numbered: false,
            items: [
              { name: 'Cotizador', line: 'Una cotización limpia con tu nombre.', href: q('/tools/quote') },
              { name: 'Tarjeta de reseñas', line: 'Una tarjeta con QR que lleva a tus reseñas.', href: q('/tools/review-card') },
              { name: 'Ayuda con respuestas', line: 'Las palabras justas para el que paga tarde o no llega.', href: q('/tools/replies') },
              { name: 'Arranca tu idea', line: '¿Solo es una idea? Calcula cuánto cobrar.', href: q('/tools/idea') },
            ],
          },
          signoff: 'BoxCutter',
        }
      : {
          subject: 'You’re in. Your portal’s ready.',
          preview: 'Leads, quotes, posts and reviews, all in one spot. Jack’s at the desk.',
          eyebrow: 'You’re in',
          headline: 'Your portal’s ready.',
          paragraphs: [
            hey,
            'This is home for the stuff that eats your evenings: new leads, quotes, posts and reviews. Jack’s at the desk to help with it.',
          ],
          button: { label: 'Open my portal', href: q('/portal') },
          list: {
            title: 'Just need one thing today? These are free.',
            numbered: false,
            items: [
              { name: 'Quote maker', line: 'A clean quote with your name on it.', href: q('/tools/quote') },
              { name: 'Review card', line: 'A QR card that sends customers to your reviews.', href: q('/tools/review-card') },
              { name: 'Reply helper', line: 'The right words for the late payer or the no-show.', href: q('/tools/replies') },
              { name: 'Idea starter', line: 'Just an idea? Work out what to charge.', href: q('/tools/idea') },
            ],
          },
          signoff: 'BoxCutter',
        };
  }

  if (kind === 'tip') {
    return es
      ? {
          subject: 'Más reseñas en dos minutos',
          preview: 'Casi todos los clientes contentos dejan una. Solo hay que pedírsela a tiempo.',
          eyebrow: 'Un consejo rápido',
          headline: 'Pide la reseña cuando el trabajo está fresco.',
          paragraphs: [
            hey,
            'Casi todos los clientes contentos sí dejan una reseña. El problema es que nadie se la pide en el momento.',
          ],
          list: {
            numbered: true,
            items: [
              { line: 'Pega tu enlace de reseñas de Google.' },
              { line: 'Imprime la tarjeta. Trae un código QR que abre tu página de reseñas.' },
              { line: 'Deja una después de cada trabajo, o manda la petición por mensaje.' },
            ],
          },
          button: { label: 'Hacer mi tarjeta', href: q('/tools/review-card') },
          closing: ['Toma unos dos minutos. Es todo por ahora, no te vamos a llenar el correo.'],
          signoff: 'BoxCutter',
        }
      : {
          subject: 'More reviews in two minutes',
          preview: 'Most happy customers will leave one. They just need asking at the right time.',
          eyebrow: 'One quick tip',
          headline: 'Ask while the job’s still fresh.',
          paragraphs: [
            hey,
            'Most happy customers will leave a review. Nobody asks them at the right moment.',
          ],
          list: {
            numbered: true,
            items: [
              { line: 'Paste your Google review link.' },
              { line: 'Print the card. It has a QR code that opens your review page.' },
              { line: 'Leave one behind after every job, or send the ask by message.' },
            ],
          },
          button: { label: 'Make my review card', href: q('/tools/review-card') },
          closing: ['Takes about two minutes. That’s it for now, we won’t crowd your inbox.'],
          signoff: 'BoxCutter',
        };
  }

  return es
    ? {
        subject: 'Una pregunta rápida',
        preview: '¿De verdad te está ahorrando tiempo? Solo responde a este correo.',
        paragraphs: [
          hey,
          'Soy Keani, yo llevo BoxCutter. Te registraste hace unos diez días y quería preguntarte: ¿el portal de verdad te está ahorrando tiempo?',
          'Si algo es confuso, no funciona o te falta, responde a este correo y cuéntame. Me llega directo y leo cada uno.',
          'Y si algún día quieres ayuda con tu sitio web o con conseguir más clientes, también hago eso. Sin presión.',
          'Este es el último de estos correos. Después de este, solo sabrás de mí si me escribes.',
        ],
        signoff: 'Keani',
        personal: true,
      }
    : {
        subject: 'Quick question',
        preview: 'Is it actually saving you time? Just hit reply.',
        paragraphs: [
          hey,
          'Keani here, I run BoxCutter. You signed up about ten days ago, so I wanted to check in: is the portal actually saving you time?',
          'If something’s confusing, broken or missing, hit reply and tell me. It comes straight to me and I read every one.',
          'And if you ever want a hand with your website or getting more customers, I do that too. No pressure.',
          'This is the last of these emails. After this, you’ll only hear from me if you write back.',
        ],
        signoff: 'Keani',
        personal: true,
      };
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const INK = '#08090b';
const BODY = '#2a2723';
const MUTED = '#7a7268';
const PAPER = '#f6f1ea';
const LINE = '#ebe3d8';
const ORANGE = '#ff9a3c';
// The brand orange is too light to read as small text on white, so orange text uses this deeper shade.
const ORANGE_TEXT = '#b0560c';
const SANS = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;
const SERIF = `Georgia,'Times New Roman',serif`;
const MONO = `'SF Mono',Menlo,Consolas,'Liberation Mono',monospace`;

// Class hooks only matter in clients that honor color-scheme; the inline styles are the real design.
const DARK_CSS = `
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (prefers-color-scheme:dark){
.bc-bg{background:#08090b!important}
.bc-card{background:#121418!important;border-color:#23262c!important}
.bc-ink{color:#ffffff!important}
.bc-body{color:rgba(255,255,255,.82)!important}
.bc-muted{color:rgba(255,255,255,.5)!important}
.bc-accent{color:#ff9a3c!important}
.bc-line{border-color:#23262c!important}
}
[data-ogsc] .bc-ink{color:#ffffff!important}
[data-ogsc] .bc-body{color:rgba(255,255,255,.82)!important}
[data-ogsc] .bc-muted{color:rgba(255,255,255,.5)!important}
[data-ogsc] .bc-accent{color:#ff9a3c!important}
[data-ogsb] .bc-bg{background:#08090b!important}
[data-ogsb] .bc-card{background:#121418!important}
`;

function wordmark() {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="24" height="24" align="center" valign="middle" bgcolor="${ORANGE}" style="width:24px;height:24px;background:${ORANGE};border-radius:7px;font-family:${SANS};font-size:13px;font-weight:700;line-height:24px;color:${INK};mso-line-height-rule:exactly">B</td>
<td class="bc-ink" style="padding-left:9px;font-family:${SANS};font-size:15px;font-weight:600;letter-spacing:-.01em;color:${INK}">BoxCutter</td>
</tr></table>`;
}

// The cell carries the color and padding so Outlook desktop, which ignores padding on links, still draws a full button.
function button(label: string, href: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 0"><tr>
<td align="center" bgcolor="${ORANGE}" style="background:${ORANGE};border-radius:999px;mso-padding-alt:14px 26px">
<a href="${escape(href)}" style="display:inline-block;padding:14px 26px;font-family:${SANS};font-size:16px;font-weight:600;line-height:20px;color:${INK};text-decoration:none;border-radius:999px;mso-padding-alt:0">${escape(label)}&nbsp;&rarr;</a>
</td></tr></table>`;
}

function listHtml(list: NonNullable<Copy['list']>) {
  const rule = `border-top:1px solid ${LINE}`;
  const title = list.title
    ? `<p class="bc-muted" style="margin:0 0 6px;font-family:${SANS};font-size:14px;line-height:20px;font-weight:600;color:${MUTED}">${escape(list.title)}</p>`
    : '';
  const rows = list.items
    .map((item, i) => {
      const number = list.numbered
        ? `<td width="34" valign="top" class="bc-accent bc-line" style="width:34px;padding:14px 0;${rule};font-family:${MONO};font-size:13px;font-weight:700;line-height:22px;color:${ORANGE_TEXT}">0${i + 1}</td>`
        : '';
      const name = !item.name
        ? ''
        : item.href
          ? `<a href="${escape(item.href)}" class="bc-ink" style="color:${INK};font-weight:600;text-decoration:none">${escape(item.name)}&nbsp;<span class="bc-accent" style="color:${ORANGE_TEXT}">&rarr;</span></a><br>`
          : `<strong class="bc-ink" style="color:${INK};font-weight:600">${escape(item.name)}</strong><br>`;
      const lineClass = item.name ? 'bc-muted' : 'bc-body';
      const lineColor = item.name ? MUTED : BODY;
      return `<tr>${number}<td valign="top" class="bc-line" style="padding:14px 0;${rule};font-family:${SANS};font-size:15px;line-height:22px">${name}<span class="${lineClass}" style="color:${lineColor}">${escape(item.line)}</span></td></tr>`;
    })
    .join('\n');
  return `${title}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px">${rows}</table>`;
}

export function signupEmail(kind: SignupEmailKind, lang: EmailLang, firstName: string, unsubscribeUrl: string) {
  const copy = copyOf(kind, lang, firstName.trim());
  const es = lang === 'es';
  const why = es
    ? 'Te llega esto porque creaste una cuenta en boxcuttersf.com.'
    : 'You’re getting this because you made an account at boxcuttersf.com.';
  const stop = es ? 'Dejar de recibir estos correos' : 'Stop these emails';
  // Marketing mail needs a real postal address. It lives in a Vercel setting, not this public repo.
  const where = `BoxCutter · ${process.env.MAILING_ADDRESS?.trim() || 'San Francisco, CA'}`;
  const buttonFirst = kind === 'welcome';

  const listText = copy.list
    ? [
        ...(copy.list.title ? [copy.list.title] : []),
        copy.list.items
          .map((item, i) => {
            const bullet = copy.list?.numbered ? `${i + 1}. ` : '- ';
            const body = item.name ? `${item.name}: ${item.line}` : item.line;
            return `${bullet}${body}${item.href ? `\n  ${item.href}` : ''}`;
          })
          .join('\n'),
      ]
    : [];
  const buttonText = copy.button ? [`${copy.button.label}: ${copy.button.href}`] : [];
  const text = [
    ...(copy.headline ? [copy.headline] : []),
    ...copy.paragraphs,
    ...(buttonFirst ? [...buttonText, ...listText] : [...listText, ...buttonText]),
    ...(copy.closing ?? []),
    copy.personal ? `${copy.signoff}\nBoxCutter · boxcuttersf.com` : `— ${copy.signoff}`,
    '---',
    why,
    `${stop}: ${unsubscribeUrl}`,
    where,
  ].join('\n\n');

  const p = (inner: string, extra = '') =>
    `<p class="bc-body" style="margin:0 0 18px;font-family:${SANS};font-size:16px;line-height:26px;color:${BODY}${extra}">${inner}</p>`;

  const footer = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px"><tr>
<td class="bc-muted" style="padding:20px ${copy.personal ? '0' : '8px'} 0;font-family:${SANS};font-size:12px;line-height:19px;color:${MUTED}">
${escape(why)} <a href="${escape(unsubscribeUrl)}" class="bc-muted" style="color:${MUTED};text-decoration:underline">${escape(stop)}</a>.<br>${escape(where)}
</td></tr></table>`;

  let content: string;
  if (copy.personal) {
    // Reads like a note Keani typed: no card, no wordmark, no button.
    content = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px"><tr><td style="padding:8px 0 0">
${copy.paragraphs.map((line) => p(escape(line))).join('\n')}
<p class="bc-ink" style="margin:26px 0 2px;font-family:${SANS};font-size:16px;line-height:24px;font-weight:600;color:${INK}">${escape(copy.signoff)}</p>
<p class="bc-muted" style="margin:0;font-family:${SANS};font-size:13px;line-height:20px;color:${MUTED}">BoxCutter &middot; <a href="${SITE}" class="bc-muted" style="color:${MUTED};text-decoration:none">boxcuttersf.com</a></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="bc-line" style="padding-top:28px;border-bottom:1px solid ${LINE};font-size:0;line-height:0">&nbsp;</td></tr></table>
</td></tr></table>
${footer}`;
  } else {
    const listBlock = copy.list ? listHtml(copy.list) : '';
    const buttonBlock = copy.button
      ? `${button(copy.button.label, copy.button.href)}<div style="height:28px;line-height:28px;font-size:0">&nbsp;</div>`
      : '';
    content = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="bc-card" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border:1px solid ${LINE};border-radius:16px">
<tr><td style="padding:28px 28px 0">${wordmark()}</td></tr>
<tr><td style="padding:40px 28px 10px">
${copy.eyebrow ? `<p class="bc-accent" style="margin:0 0 10px;font-family:${MONO};font-size:12px;line-height:16px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:${ORANGE_TEXT}">${escape(copy.eyebrow)}</p>` : ''}
${copy.headline ? `<h1 class="bc-ink" style="margin:0 0 24px;font-family:${SERIF};font-size:30px;line-height:36px;font-weight:400;letter-spacing:-.01em;color:${INK}">${escape(copy.headline)}</h1>` : ''}
${copy.paragraphs.map((line) => p(escape(line))).join('\n')}
${buttonFirst ? buttonBlock + listBlock : listBlock + buttonBlock}
${(copy.closing ?? []).map((line) => p(escape(line))).join('\n')}
${p(`&mdash; ${escape(copy.signoff)}`, ';margin-bottom:24px')}
</td></tr></table>
${footer}`;
  }

  const outerBg = copy.personal ? '#ffffff' : PAPER;
  const html = `<!doctype html>
<html lang="${lang}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escape(copy.subject)}</title>
<style>${DARK_CSS}</style>
</head>
<body class="bc-bg" style="margin:0;padding:0;background:${outerBg};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${outerBg}">${escape(copy.preview)}${'&nbsp;&zwnj;'.repeat(60)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="bc-bg" bgcolor="${outerBg}" style="background:${outerBg}"><tr><td align="center" style="padding:${copy.personal ? '28px 22px 40px' : '28px 14px 40px'}">
${content}
</td></tr></table>
</body>
</html>`;

  return { subject: copy.subject, html, text };
}
