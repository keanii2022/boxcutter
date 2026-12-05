// node lab/price.cjs out-prefix calls -- business chat (offline script) through to Jack's price card.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
(async () => {
  const [out = 'price', calls = '20'] = process.argv.slice(2);
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/jack', (route) => route.fulfill({ contentType: 'application/json', body: '{"fallback":true}' }));
  await page.route('**/api/plan', (route) => route.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
  await page.goto('http://localhost:8787/?jack&dpr=1'); await wait(3500);
  const field = '#chat form input';
  const say = async (text) => { await page.fill(field, text); await page.press(field, 'Enter'); await wait(1800); };
  // TOPIC="More customers" and calls '-' test the growth path, which skips the calls question.
  const topic = process.env.TOPIC || 'Missed calls';
  for (const text of ['Sam Test', 'sam@example.com', 'I run one', topic, 'I run a salon', 'Yes, rough number', calls].filter((t) => t !== '-')) await say(text);
  const last = await page.evaluate(() => [...document.querySelectorAll('#chat .log .jack')].map((b) => b.textContent.trim()).filter(Boolean).at(-1));
  const card = await page.evaluate(() => [...document.querySelectorAll('#chat .estimate div')].map((d) => d.innerText.replace(/\n/g, ': ')));
  const plan = await page.evaluate(() => [...document.querySelectorAll('.room-plan-panel')].map((p) => p.innerText.replace(/\n+/g, ' | ')).join(''));
  await page.screenshot({ path: `${out}-${calls}.png` });
  console.log(JSON.stringify({ last, card, plan }, null, 1));
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
})();
