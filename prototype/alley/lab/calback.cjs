// node lab/calback.cjs out-prefix -- Jack offers a call, the calendar opens, and its "Back to chat"
// bar closes it: the chat field and a "Book a call" chip come back, and the chip reopens it.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
(async () => {
  const [out = 'calback'] = process.argv.slice(2);
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/jack', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ text: 'Want to grab a time with Keani?', book: true }) }));
  await page.route('**/api/plan', (route) => route.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
  await page.goto('http://localhost:8787/?jack&dpr=1&lang=en'); await wait(3500);
  const field = '#chat form input';
  const say = async (text) => { await page.fill(field, text); await page.press(field, 'Enter'); await wait(2200); };
  for (const text of ['Sam Test', 'sam@example.com', 'I run one', 'book me a call']) await say(text);
  await wait(2500);
  const open = await page.evaluate(() => { const f = document.querySelector('#chat .calendly'); const r = f?.getBoundingClientRect(); return f && { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), back: document.querySelector('.calendly-back')?.textContent }; });
  await page.screenshot({ path: `${out}-open.png` });
  await page.tap('.calendly-back'); await wait(1500);
  const closed = await page.evaluate(() => ({ calendar: !!document.querySelector('#chat .calendly'), formShown: !document.querySelector('#chat form').hidden, chips: [...document.querySelectorAll('#chat .quick button')].map((b) => b.textContent) }));
  await page.screenshot({ path: `${out}-closed.png` });
  await page.tap('#chat .quick button', { force: true }); await wait(1500);
  const reopened = await page.evaluate(() => !!document.querySelector('#chat .calendly'));
  console.log(JSON.stringify({ open, closed, reopened }));
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
})();
