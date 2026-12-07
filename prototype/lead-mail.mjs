// Emails Keani each visitor's plan through Resend (resend.com): right away when they book a call,
// and once when they leave the page (the page sends a final save then, and only when the plan
// changed since the last one), so a single visit doesn't fill the inbox with drafts.
// Until Keani verifies boxcuttersf.com in Resend, mail has to come from onboarding@resend.dev, and
// Resend only delivers that to the address the Resend account was made with.
const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export function createLeadMail({ apiKey, to, from, endpoint = RESEND_ENDPOINT, log = console.log }) {
  return {
    enabled: Boolean(apiKey),
    async send(id, record) {
      if (!apiKey) return false;
      const name = record.plan.Name || 'Someone';
      const business = record.plan.Business ? ` · ${record.plan.Business}` : '';
      const subject = `${record.booked ? 'Booked a call' : 'New plan'}: ${name}${business} (${readOf(record)})`;
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from, to: [to], subject, html: htmlOf(record), text: textOf(record) }),
        });
        if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 200)}`);
        log(`[mail] ${id} · ${subject}`);
        return true;
      } catch (error) {
        log(`[mail] ${id} failed: ${error.message}`);
        return false;
      }
    },
  };
}

// A quick read for the subject line: booked is hot; got as far as a price, or kept talking, is warm.
function readOf(record) {
  if (record.booked) return 'hot';
  const theirMessages = record.transcript.filter((line) => line.from === 'you').length;
  if (record.plan.Plan || theirMessages >= 5) return 'warm';
  return 'cold';
}

const escape = (text) => String(text).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);

function htmlOf(record) {
  const rows = Object.entries(record.plan)
    .map(([label, value]) => `<tr><td style="padding:4px 14px 4px 0;color:#777;white-space:nowrap">${escape(label)}</td><td style="padding:4px 0">${escape(value)}</td></tr>`)
    .join('');
  const lines = record.transcript
    .map((line) => `<p style="margin:0 0 8px"><b>${line.from === 'you' ? escape(record.plan.Name || 'Them') : 'Jack'}:</b> ${escape(line.text)}</p>`)
    .join('');
  return `<div style="font:15px/1.5 -apple-system,Helvetica,Arial,sans-serif;color:#111">
<p style="margin:0 0 12px"><b>${readOf(record).toUpperCase()}</b> · ${record.booked ? 'booked a call' : 'no call booked yet'}${record.lang === 'es' ? ' · chatted in Spanish' : ''}</p>
<table style="border-collapse:collapse;margin:0 0 20px">${rows}</table>
<p style="margin:0 0 8px;color:#777">The chat</p>${lines}</div>`;
}

function textOf(record) {
  const rows = Object.entries(record.plan).map(([label, value]) => `${label}: ${value}`).join('\n');
  const lines = record.transcript.map((line) => `${line.from === 'you' ? record.plan.Name || 'Them' : 'Jack'}: ${line.text}`).join('\n');
  return `${readOf(record).toUpperCase()} · ${record.booked ? 'booked a call' : 'no call booked yet'}${record.lang === 'es' ? ' · chatted in Spanish' : ''}\n\n${rows}\n\nThe chat\n${lines}`;
}
