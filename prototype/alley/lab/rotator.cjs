// node rotator.cjs <outDir> -- checks the A–E jobs rotator cycles on its own and jumps on tap.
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
  await page.goto('http://localhost:8787/?dpr=1#point');
  await wait(2500);
  await page.evaluate(() => document.getElementById('s-plate').scrollIntoView());
  const current = () => page.$eval('[data-rotator] .slide.on h4', (el) => el.textContent);
  const seen = [await current()];
  await page.screenshot({ path: `${out}/r0.png` });
  for (let i = 1; i <= 3; i++) { await wait(3300); seen.push(await current()); }
  await page.screenshot({ path: `${out}/r1.png` });
  await page.click('#job-tab-E');
  await wait(600);
  seen.push(`tap E → ${await current()}`);
  await wait(4000);
  seen.push(`held after 4s → ${await current()}`);
  await page.screenshot({ path: `${out}/r2.png` });
  console.log(seen.join(' | '));
  if (errors.length) console.log('ERRORS\n' + errors.join('\n'));
  await browser.close();
})();
