// Draws a real San Francisco skyline (Golden Gate Bridge, 555 California, Salesforce Tower, Transamerica Pyramid,
// Coit Tower) over the owner's original logo. Ring, banner and lettering stay the original pixels.
// Run from the repo root: node clients/metropolitan-cleaning/brand/sf-skyline.cjs
// Then the 3D version: LOGO=sf <blender python> 3d/trace.py && LOGO=sf blender -b -P 3d/build.py
const fs = require('fs'), path = require('path')
const { chromium } = require(path.resolve(__dirname, '../../../node_modules/playwright-core'))
const SRC = path.join(__dirname, 'logo-original.png'), OUT = path.join(__dirname, 'logo-sf.png')
const W = 1755, H = 1242, NAVY = '#010044', RED = '#DA281D'
const RING = { cx: 877.65, cy: 689.75, outer: 485.47, inner: 312.36 }
const SEAM = 581 // rows below this stay the original pixels (banner starts at 582)
const BASE = 556, HALO = 10, CUT = 5

const navy = [], white = [], plate = []
const poly = (pts) => 'M' + pts.map((p) => p.join(',')).join(' L') + ' Z'
const rect = (x, y, w, h) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])
const quad = (p0, p1, p2, t) => [(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]]
const cubic = (p0, p1, p2, p3, t) => [0, 1].map((i) => (1 - t) ** 3 * p0[i] + 3 * (1 - t) ** 2 * t * p1[i] + 3 * (1 - t) * t * t * p2[i] + t ** 3 * p3[i])
// x of a sampled curve at height y (curve given as points with monotonic y)
const xAt = (pts, y) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) return a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) } return null }
const stripes = (y0, y1, step, thick, x0, x1) => { for (let y = y0; y + thick <= y1; y += step) { const a = typeof x0 === 'function' ? x0(y + thick / 2) : x0, b = typeof x1 === 'function' ? x1(y + thick / 2) : x1; if (b - a > 8) white.push(rect(a, y, b - a, thick)) } }

// ---- back row: plain blocks that fill the gaps, in the original's own style ----
navy.push({ d: poly([[768, BASE], [768, 352], [790, 330], [812, 330], [812, BASE]]) })
navy.push({ d: rect(893, 312, 72, BASE - 312) })
navy.push({ d: rect(1016, 392, 46, BASE - 392) })

// ---- Golden Gate Bridge: tower, deck, main cables, suspenders, the bay under it ----
const DECK = 478, DECK_H = 12, WATER = 508
const cableL = [[547, 300], [538, 452], [503, DECK]], cableR = [[585, 300], [614, 456], [704, 456]]
const curve = (c, n = 40) => Array.from({ length: n + 1 }, (_, i) => quad(c[0], c[1], c[2], i / n))
const ribbon = (pts, t) => poly([...pts.map(([x, y]) => [x, y - t / 2]), ...pts.slice().reverse().map(([x, y]) => [x, y + t / 2])])
navy.push({ d: rect(497, WATER, 207, BASE - WATER), cut: 0 })
navy.push({ d: ribbon(curve(cableL), 8) }, { d: ribbon(curve(cableR), 8) })
const spanR = curve(cableR, 200)
for (const x of [612, 634, 656, 678]) { const y = spanR.find((p) => p[0] >= x)[1]; navy.push({ d: rect(x - 2.5, y, 5, DECK - y), cut: 0 }) }
navy.push({ d: rect(497, DECK, 207, DECK_H), cut: 0 })
navy.push({ d: rect(497, 462, 22, BASE - 462) })
navy.push({ d: poly([[538, BASE], [538, DECK], [541, DECK], [541, 404], [544, 404], [544, 344], [547, 344], [547, 292], [585, 292], [585, 344], [588, 344], [588, 404], [591, 404], [591, DECK], [594, DECK], [594, BASE]]) })
white.push(rect(557, 310, 18, 38), rect(556, 362, 20, 44), rect(555, 420, 22, 44), rect(554, 512, 24, 30))
// a strip of daylight between the deck and the bay, kept thin enough that the halo closes it
plate.push(rect(497, DECK + DECK_H, 207, WATER - DECK - DECK_H))
// the pockets between the cables and the tower stay white too
plate.push(poly([[547, 300], ...curve(cableL), [538, DECK]]), poly([[585, 300], ...curve(cableR), [704, DECK], [594, DECK]]))

// ---- 555 California: the dark slab with long vertical bays ----
navy.push({ d: poly([[704, BASE], [704, 236], [716, 236], [716, 226], [766, 226], [766, 236], [780, 236], [780, BASE]]) })
for (const x of [736, 750, 764]) white.push(rect(x, 254, 6, 286))

// ---- Salesforce Tower: tallest, rounded taper ----
const sfR = Array.from({ length: 61 }, (_, i) => cubic([900, 300], [900, 205], [886, 112], [873, 86], i / 60))
const sfRight = (y) => (y >= 300 ? 900 : xAt(sfR, y) ?? 873)
navy.push({ d: 'M800,556 L800,300 C800,205 814,112 827,86 Q832,72 843,72 L857,72 Q868,72 873,86 C886,112 900,205 900,300 L900,556 Z' })
stripes(168, 540, 20, 10, 855, (y) => sfRight(y) - 9)
white.push(rect(848, 150, 4, 406))
for (const x of [838, 848, 858]) white.push(rect(x, 92, 4, 44))

// ---- Transamerica Pyramid: spire and the two wings ----
const pyL = (y) => 918 + (BASE - y) * (56 / 381), pyR = (y) => 1042 - (BASE - y) * (56 / 381)
navy.push({ d: poly([[918, BASE], [974, 175], [980, 116], [986, 175], [1042, BASE]]) })
navy.push({ d: poly([[pyL(336), 336], [pyL(336) + 7, 220], [pyL(220), 220]]), cut: 0 }, { d: poly([[pyR(336), 336], [pyR(336) - 7, 220], [pyR(220), 220]]), cut: 0 })
stripes(312, 540, 20, 10, 986, (y) => pyR(y) - 10)
white.push(rect(978, 236, 4, BASE - 236))

// ---- a slant-roofed tower kept from the original's vocabulary ----
navy.push({ d: poly([[1048, BASE], [1048, 318], [1106, 260], [1124, 260], [1124, BASE]]) })
stripes(332, 540, 20, 10, 1084, 1114)

// ---- Coit Tower on Telegraph Hill ----
navy.push({ d: 'M1100,556 Q1126,492 1168,488 Q1210,492 1245,556 Z' })
navy.push({ d: poly([[1150, 496], [1150, 380], [1154, 380], [1154, 354], [1182, 354], [1182, 380], [1186, 380], [1186, 496]]) })
white.push(rect(1159, 362, 6, 14), rect(1171, 362, 6, 14), rect(1160, 396, 4, 84), rect(1172, 396, 4, 84))

// ---- ground: the same flare into the banner corners as the original ----
const ground = poly([[497, BASE], [1245, BASE], [1304, 579], [451, 579]])

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" shape-rendering="geometricPrecision">
  <defs><clipPath id="top"><rect x="0" y="0" width="${W}" height="${SEAM}"/></clipPath></defs>
  <g clip-path="url(#top)">
    <rect width="${W}" height="${SEAM}" fill="#fff"/>
    <path fill="${RED}" fill-rule="evenodd" d="M${RING.cx - RING.outer},${RING.cy} a${RING.outer},${RING.outer} 0 1,0 ${RING.outer * 2},0 a${RING.outer},${RING.outer} 0 1,0 ${-RING.outer * 2},0 Z M${RING.cx - RING.inner},${RING.cy} a${RING.inner},${RING.inner} 0 1,0 ${RING.inner * 2},0 a${RING.inner},${RING.inner} 0 1,0 ${-RING.inner * 2},0 Z"/>
    <g fill="#fff" stroke="#fff" stroke-width="${HALO * 2}" stroke-linejoin="round">${[...navy.map((n) => n.d), ground].map((d) => `<path d="${d}"/>`).join('')}</g>
    <g fill="#fff">${plate.map((d) => `<path d="${d}"/>`).join('')}</g>
    ${navy.map((n) => `<path d="${n.d}" fill="${NAVY}" stroke="#fff" stroke-width="${n.cut ?? CUT}" stroke-linejoin="miter" paint-order="stroke"/>`).join('')}
    <path d="${ground}" fill="${NAVY}"/>
    <g fill="#fff">${white.map((d) => `<path d="${d}"/>`).join('')}</g>
  </g>
</svg>`
;(async () => {
  const html = path.join(require('os').tmpdir(), 'logo-sf.html')
  fs.writeFileSync(html, `<body style="margin:0;background:#fff"><div style="position:relative;width:${W}px;height:${H}px"><img src="file://${SRC}" style="position:absolute;inset:0;width:${W}px;height:${H}px">${svg.replace('<svg', '<svg style="position:absolute;inset:0"')}</div></body>`)
  const b = await chromium.launch({ channel: 'chrome', headless: true })
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
  await p.goto('file://' + html); await p.waitForTimeout(500)
  await p.screenshot({ path: OUT, omitBackground: false })
  await b.close(); console.log('wrote', OUT)
})()
