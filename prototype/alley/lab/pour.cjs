// node pour.cjs <outDir> [w h] -- scrolls the box into Jack, taps an answer, then scrolls into the site.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const fs = require('fs');
const [,, out, w = '390', h = '844'] = process.argv;
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const width = Number(w), height = Number(h);
  const page = await browser.newPage({ viewport: { width, height } });
  const logs = [];
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`); });
  await page.goto((process.env.URL || 'http://localhost:8787/') + '?dpr=1', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await wait(7000);
  await page.screenshot({ path: `${out}/0-box.png` });
  await page.mouse.move(width / 2, height * 0.85);
  const state = () => page.evaluate(() => ({ poured: document.body.classList.contains('poured'), meet: document.body.classList.contains('meet') }));
  // A small nudge only peeks, then springs back.
  await page.mouse.wheel(0, 60); await wait(250);
  await page.screenshot({ path: `${out}/peek.png` });
  await wait(1500);
  console.log('after small nudge:', JSON.stringify(await state()));
  // One big swipe commits; the pour plays by itself.
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 90); await wait(30); }
  for (let i = 0; i < 9; i++) { await wait(500); await page.screenshot({ path: `${out}/play-${i}.png` }); }
  await wait(1500);
  console.log('after big swipe:', JSON.stringify(await state()));
  await page.screenshot({ path: `${out}/jack-settled.png` });
  // A big swipe back plays it back to the box, then forward again.
  await wait(1200);
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -90); await wait(30); }
  await wait(4500);
  console.log('after big swipe back:', JSON.stringify(await state()));
  await page.screenshot({ path: `${out}/reverse.png` });
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 90); await wait(30); }
  await wait(5000);
  await page.click('#meet [data-answer="Scheduling"]');
  await wait(2000);
  await page.screenshot({ path: `${out}/chat.png` });
  await page.click('#chat [data-close]');
  await wait(800);
  await wait(1200);
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 90); await wait(30); }
  await wait(1500);
  await page.screenshot({ path: `${out}/site.png` });
  const final = await page.evaluate(() => ({ site: document.getElementById('point').classList.contains('open'), meet: document.body.classList.contains('meet') }));
  console.log(JSON.stringify(final));
  if (logs.length) console.log(logs.join('\n'));
  await browser.close();
})();
