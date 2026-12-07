// Draws the fog strip used around the hero logo: soft wisps that tile left to right and fade
// out at the top and bottom, saved as alpha only (the page colours it per theme).
// Run from the repo root: node clients/metropolitan-cleaning/lab/fog-texture.cjs
const fs = require('fs')
const path = require('path')
const { chromium } = require(path.resolve(__dirname, '../../../node_modules/playwright-core'))

const OUT = path.resolve(__dirname, '../site/public/art/fog.webp')

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage()
  const dataUrl = await page.evaluate(() => {
    const W = 1024, H = 320
    const hash = (ix, iy, seed) => {
      let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0
      h = Math.imul(h ^ (h >>> 13), 1274126177)
      return ((h ^ (h >>> 16)) >>> 0) / 4294967295
    }
    // Value noise that wraps every `px` cells sideways, so the strip tiles with no seam.
    const noise = (x, y, px, seed) => {
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
      const w = (i) => ((i % px) + px) % px
      const a = hash(w(x0), y0, seed), b = hash(w(x0 + 1), y0, seed), c = hash(w(x0), y0 + 1, seed), d = hash(w(x0 + 1), y0 + 1, seed)
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
    }
    const fbm = (u, v, seed) => {
      let sum = 0, amp = 0.5, total = 0
      for (let o = 0; o < 6; o++) {
        const cells = 3 * 2 ** o
        sum += amp * noise(u * cells, v * 2.2 * 2 ** o, cells, seed + o * 17)
        total += amp
        amp *= 0.5
      }
      return sum / total
    }
    const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
    const canvas = document.createElement('canvas')
    canvas.width = W; canvas.height = H
    const ctx = canvas.getContext('2d')
    const img = ctx.createImageData(W, H)
    for (let y = 0; y < H; y++) {
      const v = y / H
      const edge = step(0, 0.34, v) * step(1, 0.66, v)
      for (let x = 0; x < W; x++) {
        const u = x / W
        // Bending the lookup a little is what turns blobs into wisps.
        const bend = fbm(u, v, 91) - 0.5
        const n = fbm(u + bend * 0.09, v + bend * 0.35, 7)
        const i = (y * W + x) * 4
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255
        img.data[i + 3] = Math.round(255 * step(0.4, 0.7, n) * edge)
      }
    }
    ctx.putImageData(img, 0, 0)
    return canvas.toDataURL('image/webp', 0.82)
  })
  fs.writeFileSync(OUT, Buffer.from(dataUrl.split(',')[1], 'base64'))
  console.log('wrote', OUT, fs.statSync(OUT).size, 'bytes')
  await browser.close()
})()
