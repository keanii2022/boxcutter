// node lab/corner.cjs out-prefix [lang] -- floating cards footer, then the corner via "Need something
// else?", screenshots top and bottom of it, then the back gesture closes it.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
(async () => {
  const [out, lang = 'en'] = process.argv.slice(2);
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:8787/?jack&dpr=1&lang=${lang}`); await wait(4000);
  await page.evaluate(() => document.getElementById('cue').click()); await wait(2500);
  await page.screenshot({ path: `${out}-cards.png` });
  await page.tap('.foot-else'); await wait(2600);
  await page.screenshot({ path: `${out}-top.png` });
  const blocks = await page.$$('#corner .block');
  await blocks[1].tap({ force: true }); await wait(1200);
  await page.evaluate(() => { const c = document.getElementById('corner'); c.scrollTop = c.scrollHeight; }); await wait(600);
  await page.screenshot({ path: `${out}-bottom.png` });
  const state = await page.evaluate(() => ({ hash: location.hash, open: [...document.querySelectorAll('#corner .block')].map((b) => b.classList.contains('open')), h1: document.getElementById('corner-title').textContent }));
  await page.goBack(); await wait(800);
  const after = await page.evaluate(() => ({ hash: location.hash, hidden: document.getElementById('corner').hidden, cards: document.getElementById('ideas').classList.contains('open') }));
  console.log(JSON.stringify(state), JSON.stringify(after));
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
})();
