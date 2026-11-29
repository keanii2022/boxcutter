// node talk.cjs <outDir> -- talks to Jack (mock brain unless a key is set) and screenshots the chat.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const fs = require('fs');
const [,, out] = process.argv;
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://localhost:8787/?jack&dpr=1');
  await page.waitForFunction(() => document.body.classList.contains('meet'), null, { timeout: 60000 });
  await page.click('#meet [data-answer="Missed calls"]');
  const say = async (text) => { await wait(1300); await page.fill('#chat .reply input[name="answer"]', text); await page.press('#chat .reply input[name="answer"]', 'Enter'); };
  const lines = ['I run a plumbing shop', 'how much would it cost?', 'about 12', 'what would I save?', '8', 'like $300', 'are you a real person?', 'book a call'];
  let shot = 0;
  for (const line of lines) {
    await say(line);
    if (line === '8' || line === 'like $300' || line === 'book a call') { await wait(1300); await page.screenshot({ path: `${out}/chat-${shot++}.png` }); }
  }
  await wait(1200);
  await page.fill('#chat .reply input[name="answer"]', 'Sam Test');
  await page.fill('#chat .reply input[name="contact"]', 'sam@example.com');
  await page.press('#chat .reply input[name="contact"]', 'Enter');
  await wait(2500);
  await page.screenshot({ path: `${out}/chat-${shot++}.png` });
  const transcript = await page.$$eval('#chat .log .bubble, #chat .log .estimate', (els) => els.map((el) => `${el.className.replace('bubble ', '')}: ${el.innerText.replace(/\n/g, ' | ')}`));
  console.log(transcript.join('\n'));
  console.log('calendly frame:', await page.$('#chat .calendly, #chat a.cta') ? 'yes' : 'no');
  if (errors.length) console.log('ERRORS\n' + errors.join('\n'));
  await browser.close();
})();
