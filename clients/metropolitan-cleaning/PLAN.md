# Metropolitan Commercial Cleaning — new site

Black, glass, one red accent. A GC on a job site with a phone should see what we do and call or get a quote in seconds.
Research lives in `research/` (site.md facts, market.md trade + SF rules, design.md spec). Private owner notes in `private/` (gitignored).

Stack: Vite + React + TS + Tailwind v4 + R3F, in `site/`. Run: `cd site && npm run dev`.

## Rules
- Real facts only: phone 415-678-6348, San Francisco, Mon–Fri 8–5, 25+ years (from the current site). No testimonials, stats, certifications or client names.
- No stock photos. Marked slots for real crew photos/video.
- No "AI" in copy. The quote chat has no name.

## Steps
- [x] 1. Research: current site, market, design spec (from BoxCutter logic), 3D logo in Blender
- [ ] 2. Scaffold + tokens: glass recipe, type, motion, reduced motion
- [ ] 3. Page: top bar, hero, services, how a job runs, photo slots, contact/hours, footer
- [ ] 4. Service detail sheets (what each phase includes) that hand off to the quote chat
- [ ] 5. Quote chat sheet: scripted offline flow (job → detail → size → where → when → walkthrough or call), sends by text message or call
- [ ] 6. 3D logo on the landing page (Blender .glb, slow spin, pauses off screen, static fallback)
- [ ] 7. Check: console clean, 390px + desktop screenshots

## Waiting on the owner
- Which name is current: socials/directories say "Curbside Solutions"
- Licensed / insured / bonded? COI on request? (only show if true)
- Real crew photos and video for the marked slots
- Where booking requests should go (email endpoint); until then the chat sends by text message
- Email to show (current site has two, one looks like another business)
