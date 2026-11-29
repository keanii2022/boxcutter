// node swipe.cjs -- phone touch: a swipe off the box should pour; a swipe on the box should not.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8787/?dpr=1', { waitUntil: 'domcontentloaded' });
  await wait(6000);
  const cdp = await context.newCDPSession(page);
  const swipe = async (x, fromY, toY) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: fromY }] });
    for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: fromY + ((toY - fromY) * i) / 10 }] }); await wait(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const state = () => page.evaluate(() => ({ poured: document.body.classList.contains('poured'), meet: document.body.classList.contains('meet') }));
  await swipe(195, 360, 200); await wait(1500);
  console.log('drag on box:', JSON.stringify(await state()));
  for (let i = 0; i < 4; i++) { await swipe(330, 780, 380); await wait(700); }
  await wait(2500);
  console.log('swipes off box:', JSON.stringify(await state()));
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
})();
