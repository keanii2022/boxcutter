// node site.cjs <outDir> [w h] -- opens the site sheet and screenshots it top to bottom.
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
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://localhost:8787/?dpr=1#point');
  await wait(3500);
  const total = await page.evaluate(() => document.getElementById('point').scrollHeight);
  let i = 0;
  for (let y = 0; y < total; y += Number(h) * 0.9) {
    await page.evaluate((top) => document.getElementById('point').scrollTo(0, top), y);
    await wait(1400);
    await page.screenshot({ path: `${out}/s${String(i++).padStart(2, '0')}.png` });
  }
  console.log('shots', i, 'height', total);
  const overflow = await page.evaluate(() => document.getElementById('point').scrollWidth > window.innerWidth);
  console.log('horizontal overflow:', overflow);
  if (errors.length) console.log('ERRORS\n' + errors.join('\n'));
  await browser.close();
})();
