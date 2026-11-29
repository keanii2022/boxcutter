// node jackshot.cjs [url] [out-prefix] -- Jack at phone size: full screen plus a close-up of him.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
const url = process.argv[2] || 'http://localhost:8787/?jack&dpr=2';
const out = process.argv[3] || '/private/tmp/claude-501/-Users-enigma--Projects-boxcutter/c775b277-55db-4cb6-8c01-227d1cf7d65d/scratchpad/jack';
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url); await wait(12000);
  await page.screenshot({ path: `${out}-full.png` });
  await page.screenshot({ path: `${out}-close.png`, clip: { x: 70, y: 300, width: 250, height: 290 } });
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
})();
