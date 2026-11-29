// node stop.cjs -- one huge wheel burst should stop at Jack; a fresh burst goes on to the site.
// Then touch: fast swipes stop at Jack too.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const state = (page) => page.evaluate(() => ({ meet: document.body.classList.contains('meet'), site: document.getElementById('point').classList.contains('open') }));
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://localhost:8787/?dpr=1'); await wait(6000);
    await page.mouse.move(640, 700);
    for (let i = 0; i < 80; i++) { await page.mouse.wheel(0, 120); await wait(20); }
    await wait(4000);
    console.log('wheel, one burst:', JSON.stringify(await state(page)));
    await page.mouse.wheel(0, 400); await wait(2500);
    console.log('wheel, fresh burst:', JSON.stringify(await state(page)));
    await page.close();
  }
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://localhost:8787/?dpr=1'); await wait(6000);
    const cdp = await context.newCDPSession(page);
    const swipe = async () => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 330, y: 800 }] });
      for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 330, y: 800 - 70 * i }] }); await wait(10); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    for (let i = 0; i < 5; i++) { await swipe(); await wait(80); }
    await wait(4000);
    console.log('touch, fast swipes:', JSON.stringify(await state(page)));
    await swipe(); await wait(2500);
    console.log('touch, fresh swipe:', JSON.stringify(await state(page)));
  }
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
})();
