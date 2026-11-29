// node goo.cjs <outDir> -- pokes the goo box (taps, rapid jabs, drag+release, long press, hover reach)
// and saves a frame strip around each so pops show up as jumps between neighbouring frames.
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const fs = require('fs');
const [,, out] = process.argv;
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((d) => setTimeout(d, ms));
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const logs = [];
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`); });
  page.on('requestfinished', (r) => { if (/jack-rigged|office\.glb/.test(r.url())) logs.push(`loaded ${r.url().split('/').pop()} at ${((Date.now() - t0) / 1000).toFixed(1)}s`); });
  const t0 = Date.now();
  await page.goto((process.env.URL || 'http://localhost:8787/') + '?dpr=1', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await wait(7000);
  const cx = 195, cy = 400;
  const strip = async (name, n, gap) => { for (let i = 0; i < n; i++) { await page.screenshot({ path: `${out}/${name}-${i}.png`, clip: { x: 45, y: 230, width: 300, height: 340 } }); await wait(gap); } };
  await strip('idle', 2, 400);
  // Tap, then a second tap while the first bloom is still melting.
  await page.mouse.click(cx - 30, cy); await wait(250);
  await page.mouse.click(cx + 40, cy + 30);
  await strip('retap', 6, 60);
  await wait(1500);
  // Rapid jabs (jiggle soft limit, ripple slots).
  for (let i = 0; i < 6; i++) { await page.mouse.click(cx + (i % 3 - 1) * 30, cy + (i % 2) * 30); await wait(90); }
  await strip('jabs', 4, 80);
  await wait(2500);
  // Drag a rope out and let go.
  await page.mouse.move(cx, cy); await page.mouse.down();
  for (let i = 1; i <= 12; i++) { await page.mouse.move(cx + i * 10, cy - i * 8); await wait(16); }
  await strip('drag', 2, 60);
  await page.mouse.up();
  await strip('release', 8, 50);
  await wait(2000);
  // Long press (engulf), release.
  await page.mouse.move(cx, cy + 20); await page.mouse.down(); await wait(1200);
  await strip('engulf', 2, 200);
  await page.mouse.up();
  await strip('engulfrelease', 5, 70);
  if (logs.length) console.log(logs.join('\n'));
  await browser.close();
})();
