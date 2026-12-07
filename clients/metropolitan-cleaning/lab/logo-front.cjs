// Photographs the live 3D logo facing front, on a clear background, at exactly the framing the
// page shows it. The welcome screen flies this picture into place and the page shows it until
// the 3D logo has loaded, so both hand over to the spinning logo with no jump in size or pose.
// Run from the repo root with the dev server up: node clients/metropolitan-cleaning/lab/logo-front.cjs
// Re-run after the logo model or its camera changes.
const path = require('path')
const fs = require('fs')
const { chromium } = require(path.resolve(__dirname, '../../../node_modules/playwright-core'))

const URL = process.env.SITE_URL || 'http://127.0.0.1:5180/'
const OUT = path.resolve(__dirname, '../site/public/logo-front.webp')

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  // Desktop width gives the largest logo (420px); x2 makes an 840px picture.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
  await ctx.addInitScript(() => { try { sessionStorage.setItem('mcc-skip-welcome', '1') } catch {} })
  const page = await ctx.newPage()
  await page.goto(URL, { waitUntil: 'networkidle' })
  await page.waitForSelector('.logo-stage canvas')
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.logo-fallback')).opacity === '0')
  await page.addStyleTag({ content: '*:not(canvas) { background: none !important; } .logo-stage::before, .logo-stage .fog, .logo-fallback { display: none !important; }' })
  await page.waitForTimeout(800)
  // The same signal the welcome sends when its logo lands: the 3D logo turns to face front and starts from rest.
  await page.evaluate(() => window.dispatchEvent(new Event('mcc:landed')))
  await page.waitForTimeout(50)
  const png = await page.locator('.logo-stage').screenshot({ omitBackground: true })
  // Chrome writes the WebP itself, clear background included.
  const webp = await page.evaluate(async (src) => {
    const img = new Image()
    img.src = src
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    canvas.getContext('2d').drawImage(img, 0, 0)
    return canvas.toDataURL('image/webp', 0.9)
  }, `data:image/png;base64,${png.toString('base64')}`)
  fs.writeFileSync(OUT, Buffer.from(webp.split(',')[1], 'base64'))
  await browser.close()
  console.log('wrote', OUT)
})()
