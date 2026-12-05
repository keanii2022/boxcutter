// node lab/lock.cjs out-prefix -- opens the chat, gets past name and contact, then the server answers
// "locked" (faked with a route, no API call): the field should go dead with the closed-for-today hint,
// stay that way through a language switch, and send nothing more.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
(async () => {
  const [out = 'lock'] = process.argv.slice(2);
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  let calls = 0;
  await page.route('**/api/jack', (route) => {
    calls += 1;
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ text: "That's it for today. If you're serious about the business, grab a call.", book: true, locked: true }) });
  });
  await page.route('**/api/plan', (route) => route.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
  await page.goto('http://localhost:8787/?jack&dpr=1&lang=en'); await wait(3500);
  await page.evaluate(() => document.getElementById('talk').click()); await wait(1500);
  const field = '#chat form input';
  const say = async (text) => { await page.fill(field, text); await page.press(field, 'Enter'); await wait(2200); };
  await say('Sam Test');
  await say('sam@example.com');
  await say('I run one');
  await say('troll troll troll');
  const state = () => page.evaluate(() => {
    const input = document.querySelector('#chat form input');
    return { disabled: input.disabled, placeholder: input.placeholder, chips: [...document.querySelectorAll('#chat .quick button')].map((b) => b.textContent) };
  });
  const afterLock = await state();
  await page.screenshot({ path: `${out}-en.png` });
  await page.evaluate(() => { const b = document.getElementById('lang'); b?.click(); }); await wait(2500);
  const afterLang = await state();
  await page.screenshot({ path: `${out}-es.png` });
  await page.tap('#chat .quick button', { force: true }); await wait(1500);
  const booked = await page.evaluate(() => !!document.querySelector('#chat .calendly'));
  await page.screenshot({ path: `${out}-book.png` });
  console.log(JSON.stringify({ calls, afterLock, afterLang, booked }));
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
})();
