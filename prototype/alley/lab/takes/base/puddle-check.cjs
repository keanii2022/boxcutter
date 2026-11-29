// node puddle-check.cjs <outPrefix> -- plays the pour at phone size and shoots Jack's feet through
// the rise and drain, then at rest.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const [,, out] = process.argv;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8787/lab/takes/base/?dpr=2', { waitUntil: 'domcontentloaded' });
  await wait(9000);
  await page.keyboard.press('ArrowDown');
  for (let i = 0; i < 16; i++) {
    await wait(120);
    await page.screenshot({ path: `${out}-${String(i).padStart(2, '0')}.png`, clip: { x: 60, y: 380, width: 270, height: 220 } });
    if (i === 0) console.log('poured:', await page.evaluate(() => document.body.classList.contains('poured')));
  }
  await wait(4000);
  await page.screenshot({ path: `${out}-rest.png`, clip: { x: 70, y: 300, width: 250, height: 290 } });
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
})();
