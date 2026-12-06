# Metropolitan Commercial Cleaning — new site

Light and welcoming by default: white page, navy ink from the logo, one red accent, like the cleaning sites people already trust. A switch in the top bar (and footer) flips to the black glass look. Phone first: a GC on a job site should see what we do and call or get a quote in seconds.
Research lives in `research/` (site.md facts, market.md trade + SF rules, design.md spec, mobile.md phone patterns, critique.md punch list). Private owner notes in `private/` (gitignored).

Stack: Vite + React + TS + Tailwind v4 + three.js (R3F), in `site/`.

- Run: `cd site && npm run dev -- --port 5180` → http://127.0.0.1:5180/ (add `--host 0.0.0.0` to open it from a phone on the same network)
- Tests: `cd site && npm test`
- Screenshots + console check (dev server must be up): `node clients/metropolitan-cleaning/lab/shots.cjs` from the repo root → `screenshots/`
- 3D: `brand/3d/` holds the Blender logo (trace.py → build.py → logo.glb) and `brand/3d/art/` the service-card renders. Each card has two renders: `<name>.webp` on black for dark, `<name>-light.webp` on a clear background for light (`products.py <name> light`).
- Theme: colours are tokens at the top of `site/src/index.css` (`:root` = light, `[data-theme="dark"]` = dark); the switch lives in `site/src/theme.ts`.

## Rules
- Real facts only: phone 415-678-6348, San Francisco, Mon–Fri 8–5, 25+ years, up to 100 miles around SF (all from the current site). No testimonials, stats, certifications or client names.
- 415-678-6348 takes text messages (Keani confirmed 2026-12-05), so "Send by text" stays the chat's main button on phones.
- The name is Metropolitan Commercial Cleaning INC. "Curbside Solutions" is the old name (Keani, 2026-12-05); his socials and directory listings still show it, so they stay off the site until they are renamed.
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
- [x] 7.2 Soft interface sounds made in the browser (tap, cloth wipe on sheets, spray on the theme switch, glass chime when a request is ready), Sound on/off in the footer, one glint on the hero button (`site/src/sound.ts`)
- [ ] 8. Owner answers (below), then real photos, then a real place for booking requests to land
- [ ] 9. Deploy (domain, hosting) — Keani's call

## With the owner, in order
1. Show him the site on a phone. Get a yes or no on the lines we wrote (list below) and "25+ years" vs "over two decades".
2. License and insurance: CSLB number, insured/bonded, certificate of insurance on request. A photo of each paper is enough.
3. The email quote requests should go to, and whether to show it on the site.
4. On the next job: one crew photo, one before/after pair from the same spot, one 10-second video.
5. Old listings still say "Curbside Solutions": rename them (Google Business Profile first) or leave them off.
6. The domain: who it is registered with and the login, so the new site can replace the old one.
7. His final OK, then go live (step 9).

## Waiting on the owner
- Yes/no on four process lines we wrote: "timed to your schedule", "quote after a walkthrough", "you check the work with us before we call it done", and the storm-drain line.
- Licensed / insured / bonded? CSLB C-61/D-63 number? COI on request? GCs ask for these first; show them only if true.
- Confirm the service lists in `content.ts` (commercial: floors, restrooms, glass, trash; pressure: sidewalks, storefronts, garages, exteriors) and the storm-drain line.
- "25+ years": the old site also says "over two decades". Which is right?
- Real crew photos and video for the marked slots (before/after pairs are the most useful).
- Where booking requests should go (email endpoint). Until then the chat hands the request to the visitor's own text message app or a call, and says so.
- Email to show (the old site has two; one looks like another business). None shown for now.
