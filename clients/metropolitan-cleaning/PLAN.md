# Metropolitan Commercial Cleaning — new site

Light and welcoming by default: white page, navy ink from the logo, one red accent, like the cleaning sites people already trust. A switch in the top bar (and footer) flips to the black glass look. Pressure washing leads (the owner wants it to be the main focus, 2026-12-06): hero, first service card, first chat choice. Phone first: a building owner or GC should see what we do and call or get a quote in seconds.
Research lives in `research/` (site.md facts, market.md trade + SF rules, design.md spec, mobile.md phone patterns, critique.md punch list). Private owner notes in `private/` (gitignored).

Stack: Vite + React + TS + Tailwind v4 + three.js (R3F), in `site/`.

- Run: `cd site && npm run dev -- --port 5180` → http://127.0.0.1:5180/ (add `--host 0.0.0.0` to open it from a phone on the same network)
- Tests: `cd site && npm test`
- Screenshots + console check (dev server must be up): `node clients/metropolitan-cleaning/lab/shots.cjs` from the repo root → `screenshots/`
- 3D: `brand/3d/` holds the Blender logo (trace.py → build.py → logo.glb) and `brand/3d/art/` the service-card renders. Each card has two renders: `<name>.webp` on black for dark, `<name>-light.webp` on a clear background for light (`products.py <name> light`).
- Theme: colours are tokens at the top of `site/src/index.css` (`:root` = light, `[data-theme="dusk"]`, `[data-theme="dark"]`); which one shows follows San Francisco's sun (`site/src/sky.ts`, `site/src/theme.ts`). Add `?sky=day`, `?sky=dusk` or `?sky=night` to the address to hold one.

## Rules
- Real facts only: phone 415-678-6348, San Francisco, Mon–Sat 3am–9pm and closed Sunday (owner, via Keani 2026-12-06), 25+ years, up to 100 miles around SF. No testimonials, stats, certifications or client names.
- From the owner (2026-12-06): "25+ years" is right; the walkthrough is free and a quote/proposal is sent after it; he walks the finished job with the client; cleans are timed to the contractor's schedule.
- Quote requests go to the email in `site/src/business.ts` (owner's, 2026-12-06). The chat offers "Send by email" (opens the visitor's mail app, filled in). The address is also printed in the Contact section (Keani, 2026-12-06).
- 415-678-6348 takes text messages (Keani confirmed 2026-12-05), so "Send by text" stays the chat's main button on phones.
- The name is Metropolitan Commercial Cleaning INC, the only name used anywhere (Keani, 2026-12-06). His socials and directory listings still show an old name, so they stay off the site until they are renamed.
- No stock photos. Marked slots wait for real crew photos/video (`photoSlots` in `site/src/content.ts`).
- No "AI" in copy. The quote chat has no name.
- All copy lives in `site/src/content.ts`, `site/src/business.ts` and `site/src/chat/flow.ts`.

## Steps
- [x] 1. Research: current site, market, design spec (from BoxCutter logic), phone-first patterns, 3D logo in Blender
- [x] 2. Scaffold + tokens: glass recipe, type, motion, reduced motion
- [x] 3. Page: top bar, hero, services, contractor checklist, how a job runs, photo slots, contact/hours, footer, phone dock
- [x] 4. Service detail sheets (what each phase includes) that hand off to the quote chat
- [x] 5. Quote chat sheet: scripted offline flow (job → detail → size → where → when → walkthrough or call), sends by text message or call
- [x] 6. 3D logo on the landing page (Blender .glb, slow spin, drag to turn, pauses off screen, still fallback) + Blender art on the service cards
- [x] 7. Check: tests pass, console clean, 390px + desktop screenshots
- [x] 7.1 Light theme as the default (Keani: dark is for tech, not a cleaning company), dark kept behind a switch, service art re-rendered in Blender for light
- [x] 7.2 Soft interface sounds made in the browser (first pass: tap, cloth wipe, spray, glass chime; replaced by one dull pop in 7.11), Sound on/off in the footer, one glint on the hero button (`site/src/sound.ts`)
- [x] 7.3 Owner's answers in: pressure washing leads the site, free walkthrough then a quote, Send by email in the chat
- [x] 7.4 Shorter page (Keani: too much scrolling). Phone went from 5.7 screens to 3.6: the lead service keeps its full card and the other two fold into rows, bullets live in the sheets, the contractor "send four things" block is gone (the post-construction sheet already says it), empty photo slots sit three across, tighter spacing
- [x] 7.5 "How a job runs" steps cut (Keani: reads amateur). Its promises are one quiet line under the hero button: Free walkthrough · Written quote · Final walk with you (`promises` in `content.ts`). Page is now about 3 phone screens
- [x] 7.6 Services are a shelf, not cards (Keani: the full-screen sheet felt like leaving the page). Three bare objects with names; tap one and it grows where it sits, the others shrink, and its details unfold underneath on the same page (`site/src/components/Services.tsx`). The full-screen service sheet is gone; only the quote chat is a sheet now
- [x] 7.7 Pull people into pressure washing without more words. Right under the hero is a dirty concrete slab the visitor washes clean with a finger (`site/src/components/WashStage.tsx`, spray sound, mist; washing it lights up Get a quote). Service objects float on their own with no ground (float renders from `brand/3d/art/products.py … float`). A "send a photo of what needs cleaning" band opens a text with the ask filled in (`PhotoAsk.tsx`; worded for any surface, not just sidewalks). A drag-to-compare before/after slider is built (`BeforeAfter.tsx`) and waits for a real photo pair: set `beforeAfter` in `site/src/content.ts`. The slab is a render and reads as a toy, never as job proof. The spinning 3D logo stays as the hero (Keani: the logo is the landing); the slab is its own short section below it. On black the all-grime slab gets lifted grime so it doesn't vanish
- [x] 7.8 Keani's pass after trying it on a phone: the wash slab came off the page (felt pointless on its own; the component and its lab page `site/lab-wash.html` stay, and it now holds the finger while dirty instead of letting the page scroll). Service objects sit right under the hero. The photo text now carries blank Name / Address / What it is / Best time to call lines. Owner facts, as corrected by Keani the same night: open Mon–Sat 3am–9pm, closed Sunday; emergency service, by phone (`site/src/business.ts`, hero status line, Contact rows)
- [x] 7.9 "Why Metropolitan" in one line (`site/src/components/Why.tsx`, facts in `reasons` in `content.ts`): five confirmed facts roll past one at a time under the services, with story-style bars to jump between them. Keani's rule: it must not take a chunk of the page
- [x] 7.10 Logo with a real San Francisco skyline, as an option, not swapped in: `brand/logo-sf.png` (drawn by `brand/sf-skyline.cjs` over the original, so ring, banner and lettering are the owner's pixels) and its 3D build `brand/3d/logo-sf.glb` (`LOGO=sf` on trace.py and build.py). Keani said swap it in (2026-12-07): it is now the site's logo everywhere (hero, top-bar mark, favicon, still; re-rendered with `art/run.sh ../logo-sf.blend logo_stills.py`). `?logo=original` spins the first version for comparing. The owner still has to see it
- [x] 7.11 Background sound (Keani: serene, nothing janky, and it's for a 50-year-old owner, so plain and professional). First three (held chord, water, bay with a foghorn) were too loud and too grand; Keani kept the bay idea and turned it down three times. Now one bed, very quiet surf (`site/src/ambience.ts`): a far wash, low slow waves (a wave that rushes in reads as loud), gulls far off every 15 to 35 seconds (five kinds of call picked at random, sometimes a second bird answers), and a cable car ding-ding every half minute or so. It fades in after the visitor's first tap, stops when the tab is hidden, and follows the sound button, which is now in the top bar next to light/dark (and in the footer). Button sounds are one brief dull pop everywhere (`site/src/sound.ts`); the wipe, spray and glass chime are gone. The top-left name reads MCC SF (Keani)
- [x] 7.13 Fog around the spinning logo only (Keani: not the whole site, and never fog in a box). One thin layer behind the logo, two in front and low so the skyline stays clear; wider than the logo and fading to nothing on every side (`.fog` in `site/src/index.css`, layers in `LogoStage.tsx`). The strip is `site/public/art/fog.webp`, drawn by `lab/fog-texture.cjs`, coloured per theme (`--fog-front`, `--fog-shade`, `--fog-back`); in light mode the white fog rides on a blue-grey body, because white fog on a white page only shows where it crosses the logo. The top bar's number and switches sit in matching pills
- [x] 7.14 Welcome screen, on every load (`site/src/components/Welcome.tsx`, `welcome.css`). Keani's second pass: the first one was too quick and the black text was plain, so it is slow and grand on purpose. Arrival (about 2.6s): fog fades in, a glow opens behind the logo, the logo comes out of the blur far off, then "San Francisco", "Welcome" in a tall thin serif in the brand's navy (white at night), a hairline, "Tap to enter". Leaving (about 3s): the words lift away, the fog parts, the logo comes all the way forward and lands on the page's own logo, which turns to face front for the hand-over, while the top bar and hero text rise in. The tap starts the background sound. A tap during the arrival cannot skip it; with no tap it lifts by itself 6 seconds in. Any tap anywhere on the page starts the sound (it only started from the logo before). `lab/shots.cjs` skips the welcome with a session key only the scripts set. The flying logo and the picture shown before the 3D logo loads are both `site/public/logo-front.webp`, a photo of the live 3D logo facing front (`lab/logo-front.cjs`, re-run if the model or camera changes), so the hand-over to the spinning logo is exact; Keani's recording showed the old flat picture landing smaller and ghosting
- [x] 7.15 The look follows the sky over San Francisco (Keani). Light by day, a dusk look (faint peach page, warm glow at the top, pink fog) from 30 minutes before sunrise to 45 after and from 45 before sunset to 30 after, dark at night. Sun times are worked out in the browser (`site/src/sky.ts`, tested against the almanac; `index.html` carries a small copy so the right look is there before the first paint, and a test checks the two agree). It is always San Francisco's sky, wherever the visitor is. The top-bar switch flips dark / not dark and holds until the sky next changes, then the page follows the sky again (`site/src/theme.ts`). `?sky=day|dusk|night` holds one look, for showing someone and for `lab/shots.cjs`. Dusk colours are the `[data-theme="dusk"]` block in `index.css`
- [ ] 7.12 The quote chat stays a rules bot, not Jack (Keani: the site is free work, save cost and wiring). Order: interview the owner (Keani has the question list), turn each answer into a fixed reply in his words with one honest fallback (call or text), then test with chat scenarios as real tests
- [ ] 8. Rest of the owner answers (below), then real photos, then requests sent straight from the site (needs a form service account)
- [ ] 9. Deploy (domain, hosting) — Keani's call

## With the owner, in order
1. Done 2026-12-06: he saw it and answered the lines we wrote. Still open from that list: the service lists and the storm-drain line.
2. License and insurance: CSLB number, insured/bonded, certificate of insurance on request. A photo of each paper is enough.
3. Email for quote requests: done, and shown in Contact.
4. On the next job: one crew photo, one before/after pair from the same spot, one 10-second video.
5. Old listings still show the old name: rename them to Metropolitan (Google Business Profile first) or leave them off.
6. The domain: who it is registered with and the login, so the new site can replace the old one.
7. His final OK, then go live (step 9).

## Waiting on the owner
- Yes/no on the storm-drain line (the other process lines are confirmed).
- Licensed / insured / bonded? CSLB C-61/D-63 number? COI on request? GCs ask for these first; show them only if true.
- Confirm the service lists in `content.ts` (commercial: floors, restrooms, glass, trash; pressure: sidewalks, storefronts, garages, exteriors) and the storm-drain line.
- Real crew photos and video for the marked slots (before/after pairs are the most useful).
- Sending requests straight from the site (no mail or text app in between) needs a form service account in his or Keani's name. Until then the chat hands the request to the visitor's own text or mail app, or a call, and says so.
