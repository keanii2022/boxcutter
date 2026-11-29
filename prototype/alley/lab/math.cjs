// node math.cjs <outDir> [w h] -- screenshots the math section once it has scrolled in.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const fs = require('fs');
const [,, out, w = '390', h = '844'] = process.argv;
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8787/?dpr=1#point');
  await wait(2500);
  await page.evaluate(() => document.getElementById('s-math').scrollIntoView());
  await wait(2500);
  await page.screenshot({ path: `${out}/math.png` });
  if (errors.length) console.log('ERRORS\n' + errors.join('\n'));
  await browser.close();
})();
