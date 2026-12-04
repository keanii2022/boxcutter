// node lab/crowd.cjs [lang] -- the floating cards on a short phone screen (Chrome on iPhone, toolbars
// showing): counts overlapping cards, cards under the middle block, and how many sit above vs below
// it, every half second for 30s, with the toolbar sliding (viewport height changing) halfway.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
const lang = process.argv[2] || 'es';
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:8787/?jack&dpr=1&lang=${lang}`); await wait(5000);
  await page.evaluate(() => document.getElementById('cue').click()); await wait(1500);
  const sample = () => page.evaluate(() => {
    const cards = [...document.querySelectorAll('#ideas .idea')].filter((c) => !c.classList.contains('gone')).map((c) => ({ t: c.textContent, r: c.getBoundingClientRect() }));
    const mid = document.querySelector('.ideas-center').getBoundingClientRect();
    const hit = (a, b) => a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2;
    let overlaps = 0;
    const pairs = [];
    for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) if (hit(cards[i].r, cards[j].r)) { overlaps++; pairs.push(`${cards[i].t} / ${cards[j].t} @${Math.round(cards[i].r.top)},${Math.round(cards[j].r.top)}`); }
    const under = cards.filter((c) => hit(c.r, mid)).length;
    const above = cards.filter((c) => c.r.bottom <= mid.top + 2).length;
    const below = cards.filter((c) => c.r.top >= mid.bottom - 2).length;
    const off = cards.filter((c) => c.r.bottom < 0 || c.r.top > innerHeight || c.r.right < 0 || c.r.left > innerWidth).length;
    return { n: cards.length, overlaps, under, above, below, off, pairs: pairs.join(' | ') };
  });
  let worst = { overlaps: 0, under: 0, off: 0 };
  const log = [];
  for (let i = 0; i < 60; i++) {
    if (i === 20) await page.setViewportSize({ width: 390, height: 740 });
    if (i === 30) await page.setViewportSize({ width: 390, height: 664 });
    const s = await sample();
    for (const k of Object.keys(worst)) worst[k] = Math.max(worst[k], s[k]);
    if (s.pairs) log.push(`  ${(i / 2).toFixed(1)}s overlap: ${s.pairs}`);
    if (i % 6 === 0) log.push(`${(i / 2).toFixed(0)}s ${JSON.stringify(s)}`);
    await wait(500);
  }
  console.log(log.join('\n'));
  console.log('worst', JSON.stringify(worst));
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
})();
