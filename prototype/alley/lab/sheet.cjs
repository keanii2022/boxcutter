// node sheet.cjs <out.png> <img...> -- lays images out in a 6-wide contact sheet
const { chromium } = require('/Users/enigma./Projects/approval-desk/node_modules/playwright-core');
const fs = require('fs');
const [,, out, ...imgs] = process.argv;
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1200, height: 400 } });
  const cells = imgs.map((f) => `<figure><img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}"><figcaption>${f.split('/').pop()}</figcaption></figure>`).join('');
  await page.setContent(`<style>body{margin:0;background:#333;display:grid;grid-template-columns:repeat(6,200px)}figure{margin:0}img{width:200px}figcaption{color:#fff;font:11px sans-serif}</style>${cells}`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
})();
