// Screenshots + console check in headless system Chrome.
// Run from the repo root: node clients/metropolitan-cleaning/lab/shots.cjs
const path = require('path')
const { chromium } = require(path.resolve(__dirname, '../../../node_modules/playwright-core'))

const URL = process.env.SITE_URL || 'http://127.0.0.1:5180/'
const OUT = path.resolve(__dirname, '../screenshots')
const VIEWS = [
  { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'desktop', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
]
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  let problems = 0
  for (const v of VIEWS) {
    const { name, ...opts } = v
    const ctx = await browser.newContext(opts)
    const page = await ctx.newPage()
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') {
        problems++
        console.log(`[${name}] console.${m.type()}: ${m.text()}`)
      }
    })
    page.on('pageerror', (e) => { problems++; console.log(`[${name}] pageerror: ${e.message}`) })
    page.on('requestfailed', (r) => { problems++; console.log(`[${name}] failed: ${r.url()}`) })
    page.on('response', (r) => { if (r.status() >= 400) { problems++; console.log(`[${name}] ${r.status()}: ${r.url()}`) } })

    await page.goto(URL, { waitUntil: 'networkidle' })
    await wait(2500)
    await page.screenshot({ path: `${OUT}/${name}-1-hero.png` })

    // Wash the slab under the hero: drag across it in rows, then a quote button should light up
    // The slab bobs, so Playwright never sees it as stable: scroll by hand
    await page.evaluate(() => document.querySelector('.wash').scrollIntoView({ block: 'center' })); await wait(1900)
    const slab = await page.locator('.wash-canvas').boundingBox()
    if (slab) {
      for (let row = 0.22; row < 0.85; row += 0.1) {
        await page.mouse.move(slab.x + slab.width * 0.12, slab.y + slab.height * row)
        await page.mouse.down()
        await page.mouse.move(slab.x + slab.width * 0.9, slab.y + slab.height * (row + 0.06), { steps: 14 })
        await page.mouse.up()
      }
      await wait(1400)
      await page.screenshot({ path: `${OUT}/${name}-1b-washed.png` })
      const lit = await page.locator('.btn-red.lit').count()
      console.log(`[${name}] washing lights the quote button: ${lit ? 'yes' : 'NO'}`)
    } else console.log(`[${name}] wash slab: MISSING`)

    // Scroll through so every section reveals, then take the whole page.
    const h = await page.evaluate(() => document.documentElement.scrollHeight)
    for (let y = 0; y < h; y += 500) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await wait(180) }
    await page.evaluate(() => window.scrollTo(0, 0)); await wait(400)
    await page.screenshot({ path: `${OUT}/${name}-2-full.png`, fullPage: true })

    await page.locator('#services').scrollIntoViewIfNeeded(); await wait(500)
    await page.evaluate(() => document.getElementById('services').scrollIntoView({ block: 'start' })); await wait(500)
    await page.screenshot({ path: `${OUT}/${name}-3-services.png` })

    // Tap an object: it grows in place and its details unfold under the shelf
    await page.locator('.shelf-item').first().click(); await wait(900)
    await page.screenshot({ path: `${OUT}/${name}-4-service-sheet.png` })
    const stayed = (await page.locator('.sheet.open').count()) === 0 && (await page.locator('.shelf-panel.open').count()) === 1
    console.log(`[${name}] service opens in place: ${stayed ? 'yes' : 'NO'}`)
    // Hand off to the quote chat with the job filled in
    await page.locator('.shelf-panel .btn-red').click(); await wait(900)
    await page.screenshot({ path: `${OUT}/${name}-5-chat-start.png` })

    const chip = async (text) => { await page.locator('.sheet.open .chip', { hasText: text }).first().click(); await wait(1700) }
    const type = async (text) => { await page.locator('.sheet.open .composer input').fill(text); await page.keyboard.press('Enter'); await wait(1700) }
    await chip('Sidewalk or storefront')
    await chip('Half a block')
    await type('SoMa, 4th and Folsom')
    await chip('In the next 2 weeks')
    await wait(900)
    await page.screenshot({ path: `${OUT}/${name}-6-chat-mid.png` })
    await chip('Pick a time')
    await page.locator('.sheet.open .chip').first().click(); await wait(1700)
    await chip('8–10am')
    await type('Sam, Test Builders')
    // Phones skip the phone-number step (a text already carries it); desktops ask.
    if (await page.locator('.sheet.open .composer input[type="tel"]').count()) await type('415 555 0123')
    await wait(600)
    await page.screenshot({ path: `${OUT}/${name}-7-chat-done.png` })
    const smsLink = page.locator('.sheet.open a[href^="sms:"]')
    if (await smsLink.count()) {
      const sms = await smsLink.first().getAttribute('href')
      console.log(`[${name}] sms link ok: ${sms && sms.includes('Preferred') ? 'yes' : 'NO'}`)
    } else console.log(`[${name}] no sms button (expected on desktop)`)

    // Back button closes the sheet
    await page.goBack(); await wait(700)
    const stillOpen = await page.locator('.sheet.open').count()
    console.log(`[${name}] back closes sheet: ${stillOpen === 0 ? 'yes' : 'NO'}`)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    console.log(`[${name}] horizontal overflow: ${overflow ? 'YES' : 'no'}`)
    // The switch flips to dark, and the choice survives a reload
    await page.evaluate(() => window.scrollTo(0, 0)); await wait(300)
    await page.locator('.bar .theme-btn').click(); await wait(500)
    await page.reload(); await wait(2500)
    const theme = await page.evaluate(() => document.documentElement.dataset.theme)
    console.log(`[${name}] switch to dark sticks: ${theme === 'dark' ? 'yes' : 'NO'}`)
    await page.screenshot({ path: `${OUT}/${name}-8-dark-hero.png` })
    await page.locator('#services').scrollIntoViewIfNeeded(); await wait(900)
    await page.screenshot({ path: `${OUT}/${name}-9-dark-services.png` })
    await ctx.close()
  }
  await browser.close()
  console.log(problems ? `${problems} console/network problems` : 'console clean')
})()
