# Metropolitan Commercial Cleaning — design spec

Black, glass, one red accent. Built for a GC on a job site holding a phone: see what they do, call or get a quote, done.
Feel: Apple product page with no fun-house parts. Everything moves a little and quickly, nothing bounces.

---

## 1. What we take from BoxCutter (logic only)

### Cards
- **Glass recipe pattern:** each card is a translucent fill + 1px border of the same hue at about 2x the fill alpha + `backdrop-filter: blur(14–18px)` + a dark drop shadow + a 1px inner top highlight (`inset 0 1px 0 rgba(255,255,255,.07)`). The highlight is what makes it read as glass and not grey.
- **One tint variable per card:** `--tint: r, g, b` feeds `rgba(var(--tint), a)` for border, fill and text (`color-mix(in srgb, rgb(var(--tint)) 30%, #fff)`). We keep the variable idea but use a single tint (navy) across the site.
- **One solid card in a glass field** gets attention (BoxCutter's cream "hire" card). We use that for the single primary action: the red "Get a quote" button is the only solid-colored thing on screen.
- **Press/hold:** pointer capture on `pointerdown`; a move under 8px counts as a tap; holding still 280ms starts a hold state. Springs use Apple's model, *response (s) + damping ratio*: `k = (2π/response)²`, `c = 2·ζ·(2π/response)`. Near-critical (ζ 0.9–1.0) for anything that should feel solid; BoxCutter's jelly (ζ 0.2–0.3) is what we drop.
- **Entry:** sections get a class `in` the first time they're 25% up from the bottom (`IntersectionObserver`, `rootMargin: 0px 0px -25% 0px`), then fade + rise. Never re-animate on scroll back.
- **Curves worth reusing:** `--ease: cubic-bezier(0.2, 0.7, 0.2, 1)` (the house curve: fast start, long soft landing) and `cubic-bezier(0.2, 0.8, 0.2, 1)` for open/scale. Overshoot curves (`0.3, 1.5, 0.4, 1`) stay out.

### Moving between views
- No router. Views are fixed full-screen sheets toggled by a class `open`: hidden state is `opacity 0; translateY(24px); visibility hidden`, open is `opacity 1; transform none`. Transition `opacity .45s ease, transform .55s var(--ease)`, with `visibility 0s .55s` on close so it stays clickable-free only after the fade ends.
- In-page jump links: `preventDefault` + `scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })`. The current link is tracked with an observer at `rootMargin: -35% 0px -55% 0px` (a section counts as current when it crosses the band 35–45% down the screen). On phones the link strip scrolls sideways to keep the current one centered.
- Seamless because: one curve everywhere, every sheet opens from where you are (no page load), background loops pause while a sheet covers them.
- Focus: on open, remember `document.activeElement`; on close, return focus to it with `{ preventScroll: true }`. Esc closes. Tab is trapped inside the open sheet (first/last focusable wrap). `inert` on what's behind.
- Rotating content: one slide at a time every 3600ms while on screen, a tap holds it 7000ms. Old slide gets `off` for 550ms then clears.

### Chat feel
- Typing dots show for a **minimum 650ms** even if the answer is instant (`Promise.all([answer, wait(650)])`). That beat is the whole "someone's there" trick.
- Bubbles: max-width 80%, padding 10×14, radius 18, the corner nearest the speaker cut to 6px. Gap 8px. Enter: `opacity 0 → 1, translateY(6px) → 0` over 0.3s `var(--ease)`.
- Typing bubble: 38×18 with three 3px dots (radial-gradient, 13px repeat) pulsing opacity 1 → 0.6 → 1 over 1s.
- Order on each turn: your bubble → chips clear → dots → answer bubble → new chips → focus the text field `{ preventScroll: true }`.
- One question per bubble. Chips are the fast path (min-height 36, radius 18, outline only); the text field stays open as a backup.
- Ending: the last message hands over the action (calendar / call) and chips point somewhere next, so it never dead-ends.
- Mobile keyboard: the sheet pins itself to `visualViewport` (set `height = vv.height`, `translateY(vv.offsetTop)` on `resize` + `scroll`), and if the log was at the bottom (within 24px) it stays at the bottom. Ignore viewport shrink when `vv.scale > 1.01` (pinch zoom, not keyboard). Inputs are 16px so iOS doesn't zoom.
- Sheet opens with `opacity .3s ease`; on close it's set `hidden` after 300ms.

---

## 2. Identity tokens

```css
:root {
  color-scheme: dark;
  /* Brand */
  --red: #D9291C;          /* solid fills only (button, dot); white text on it = 4.9:1 */
  --red-text: #FF4A3D;     /* red as text/icon on black = 6.3:1 (raw #D9291C is 4.3, fails small text) */
  --navy: 0, 0, 68;        /* #000044 as rgb triplet: never text, only glass tint and glow */
  /* Neutrals */
  --bg: #000;
  --bg-raised: #0a0a0f;
  --ink: rgba(255,255,255,.92);
  --ink-2: rgba(255,255,255,.64);   /* body copy, ~8:1 */
  --ink-3: rgba(255,255,255,.50);   /* captions only, ~5.3:1; nothing dimmer */
  --hairline: rgba(255,255,255,.10);
  /* Motion */
  --ease: cubic-bezier(0.2, 0.7, 0.2, 1);
  --ease-open: cubic-bezier(0.2, 0.8, 0.2, 1);
  --t-press: 120ms; --t-ui: 200ms; --t-enter: 450ms; --t-sheet: 400ms;
  /* Shape */
  --r-sm: 12px; --r-md: 18px; --r-lg: 24px; --r-pill: 999px;
  /* Space (4px base) */
  --s1: 4px; --s2: 8px; --s3: 12px; --s4: 16px; --s5: 24px; --s6: 32px; --s7: 48px; --s8: 72px; --s9: 112px;
  --gutter: 20px;            /* 390px phone */
  --maxw: 1120px;
}
@media (min-width: 900px) { :root { --gutter: 40px; } }
```

**Color use:** black page, white type, red appears in exactly three places: the "Get a quote" button, the step numbers, and the phone link hover/underline. Navy lives inside the glass (below) and as a faint radial glow behind the hero logo: `radial-gradient(60% 50% at 50% 40%, rgba(var(--navy), .55), transparent 70%)`. White from the logo shows up as type.

### Glass recipe (one card style, everywhere)
```css
.glass {
  background: linear-gradient(180deg, rgba(var(--navy), .32), rgba(var(--navy), .18)), rgba(255,255,255,.035);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  backdrop-filter: blur(18px) saturate(140%);
  border: 1px solid rgba(255,255,255,.09);
  border-radius: var(--r-lg);
  box-shadow: 0 10px 30px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.08);
}
@supports not (backdrop-filter: blur(1px)) { .glass { background: #0b0b1e; } }
```
Blur only shows over something, so put the navy glow or photo slots behind card rows; on flat black the card still reads through the fill + highlight.

### Type
- Stack: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", Inter, "Helvetica Neue", Arial, sans-serif`. Load Inter (self-hosted woff2, 400/600/700) only as fallback for non-Apple devices. One family, no second font.
- Numbers: `font-variant-numeric: tabular-nums` on phone, hours, step numbers.

| Role | Phone 390 | Desktop | Weight / tracking / line |
|---|---|---|---|
| Hero title | 40px | 72px | 700 / -0.03em / 1.05 |
| Section title | 28px | 44px | 700 / -0.02em / 1.1 |
| Card title | 20px | 22px | 600 / -0.01em / 1.25 |
| Body | 17px | 17px | 400 / 0 / 1.5 |
| Small / label | 13px | 13px | 600 / 0.06em uppercase / 1.3 (section eyebrows only) |
| Button | 17px | 17px | 600 / 0 / 1 |

Use `clamp()` between the two: hero `clamp(40px, 6vw + 16px, 72px)`, section `clamp(28px, 3vw + 16px, 44px)`.

---

## 3. Motion rules
- Short and crisp: press 120ms, hover/state 200ms, section entry 450ms, sheet 400ms. Nothing over 550ms except the logo spin.
- No overshoot, no wobble, no tilt-follow-cursor. Springs, if used in JS, ζ ≥ 0.9.
- **Press:** `:active { transform: scale(.98); transition: transform var(--t-press) var(--ease); }` on buttons and cards. Release goes back at 200ms.
- **Hover (pointer: fine only):** card border to `rgba(255,255,255,.18)`, lift `translateY(-2px)`, 200ms. No glow.
- **Section entry:** `.reveal { opacity: 0; transform: translateY(16px); } .reveal.in { opacity: 1; transform: none; transition: opacity .45s ease, transform .45s var(--ease); }` Cards in a row stagger 60ms each, max 3.
- **Sheet:** slides up 24px + fades, 400ms `var(--ease-open)`; backdrop `rgba(0,0,0,.6)` fades 300ms.
- **Reduced motion** (`prefers-reduced-motion: reduce`): logo stops on a 3/4 angle, reveals show instantly, smooth scroll becomes `auto`, sheet is opacity only 150ms. Typing dots stay (they're information) but the delay drops to 300ms.

---

## 4. Page structure: one page + one sheet

Pick: **single scrolling page, with the quote chat as an overlay sheet.** No separate views.
Why: the owner wants it to the point and GCs want to call or quote fast. One page means no "where's the menu" moment, the phone number and quote button are always one tap away, and it's what people expect from a trade business. The sheet keeps the chat from becoming a page you get lost in, and closing it drops you right where you were.

Order:
1. Top bar (sticky)
2. Hero: what we do + the two actions + spinning logo
3. Services (3 cards)
4. How a job runs (4 steps)
5. Crew photo slot
6. Contact + hours
7. Footer (one line)

Section padding: `var(--s8)` top/bottom on phone, `var(--s9)` on desktop. Content in `max-width: var(--maxw); margin: 0 auto; padding: 0 var(--gutter)`.

---

## 5. Components

### Top bar
- Sticky, 56px tall (64 desktop), `background: rgba(0,0,0,.72); backdrop-filter: blur(20px) saturate(160%); border-bottom: 1px solid var(--hairline)`. Hairline appears only after scrolling 8px (toggle a class).
- Left: logo mark 28px + "Metropolitan" in 600 17px (full name on desktop).
- Right on phone: round 44×44 phone icon button (`tel:+14156786348`, aria-label "Call 415-678-6348") + red "Get a quote" pill (height 40, visual; tap area padded to 44).
- Right on desktop: jump links "Services · How it works · Contact" (ink-2, current one ink) + "415-678-6348" as text link + red pill.
- Respects `env(safe-area-inset-top)`.

### Hero
- Phone: stacked. Eyebrow "San Francisco · Commercial cleaning" (label style, ink-3). Title "Job sites handed over clean." Sub (ink-2, 17px, max 32ch): "Post-construction cleanup, commercial cleaning and pressure washing for contractors and building owners."
- Buttons, full width, 52px tall, radius `--r-md`, gap 12: primary red "Get a quote" (opens sheet); secondary glass "Call 415-678-6348".
- Logo below the buttons on phone (220px square), right column on desktop (2-column grid 7/5, logo 380px, vertically centered). Hero min-height `min(88svh, 820px)` desktop, auto on phone.
- **Spinning 3D logo:** the logo mark as a CSS 3D coin. Front + back faces (same SVG, back mirrored) plus ~10 stacked edge layers `translateZ(-1px … -10px)` in a darker navy-grey for thickness. Container `perspective: 1200px`; spin `rotateY(0 → 360deg)` linear, **24s per turn**, slight fixed tilt `rotateX(-8deg)`. Pause the animation when off screen (observer toggles `animation-play-state`) and when the sheet is open. Navy glow sits behind it. No three.js needed; if a real modeled logo is wanted later, swap in a `<canvas>` with the same 24s/turn rule.

### Service cards
Order matters: Post-construction first (it's the GC money), then Commercial cleaning, then Pressure washing.
- Phone: stacked, full width, gap 12. Desktop: 3 columns, gap 20; first card can span full row above the other two only if copy runs long, otherwise equal.
- Card: `.glass`, padding 24 (28 desktop), radius `--r-lg`. Inside: 24px line icon (stroke 1.75, ink), title, 2-line description (ink-2), then 3 short bullet facts with a 4px red dot. Whole card is a button that opens the quote sheet with job type pre-filled (skips Q1).
- Copy:
  - **Post-construction cleanup** — "Rough, final and touch-up cleans so you hand over on time." Bullets: Dust and debris out · Windows, fixtures, floors · Ready for walkthrough
  - **Commercial cleaning** — "Offices, retail and shared spaces, nightly or weekly." Bullets: Set schedule · Same crew each time · Supplies included
  - **Pressure washing** — "Sidewalks, storefronts, garages and loading docks." Bullets: Gum and grime off · Early-morning slots · SF water rules followed
  (Facts like "supplies included" must be confirmed with the owner before launch.)

### How a job runs
- Title "How a job runs". Four steps: **1 Call or quote** "Tell us the job, size and date." **2 Walkthrough** "We see the site and give you a firm price." **3 We clean** "Crew shows up on the day, does the list." **4 Sign-off** "You walk it with us. Not right, we fix it."
- Phone: vertical list, each row = red number (28px, 700, `--red-text`, tabular) + title/line, a 1px hairline connecting numbers down the left. Desktop: 4 columns, hairline runs across the top through the numbers. No cards here, just type on black: contrast with the glass row above.

### Photo / video slot
- Real crew only, no stock. Until photos exist: a 16:9 box (4:5 on phone), radius `--r-lg`, `border: 1px dashed rgba(255,255,255,.18)`, fill `rgba(255,255,255,.02)`, centered camera icon + "Crew photo coming" in ink-3 13px label. Same component later takes `<img>`/`<video muted playsinline loop>` with `object-fit: cover`.
- Desktop: one wide slot + two small ones in a 2:1 grid. Phone: one slot, the others scroll sideways (scroll-snap, 85% width).

### Contact + hours
- `.glass` block, 2 columns desktop / stacked phone.
- Left: big phone link "415-678-6348" (32px/700, tabular, `tel:`), under it "Call or text. We pick up." Red "Get a quote" button. Email line if provided.
- Right: hours table (two columns, tabular-nums, rows separated by hairline): placeholders until confirmed, e.g. "Mon–Fri 7am–6pm", "Sat by appointment", "After-hours jobs: ask". Then "Serving San Francisco and the Bay Area" and "Licensed and insured" (only if true).
- Footer: "© Metropolitan Commercial Cleaning Inc. · San Francisco" in ink-3, 13px.

### "Get a quote" chat sheet
- Phone: full-screen sheet. Desktop: 440px wide panel docked right, full height, with dimmed page behind. `role="dialog" aria-modal="true" aria-labelledby` the header.
- Background `rgba(8,8,14,.96)` + blur 20px. Header 56px: title "Get a quote", sub "Usually takes a minute" (ink-3), close button 44×44 round glass. No avatar, no name: it speaks as "we".
- Bubbles as in section 1: theirs (ours) `rgba(255,255,255,.08)`, user's white `#f2f2f5` with black text. Chips: outline `rgba(255,255,255,.18)`, height 44, radius pill, 15px/500. Selected chip flashes red fill 120ms then becomes the user's bubble.
- Text field always at the bottom (16px, radius 22, height 48) with a 44×44 send arrow; placeholder matches the question.
- Script (offline, state machine `type → size → date → contact → done`), 650ms dots before each of our lines; first line shows with no dots on open:
  1. "What kind of job?" — chips: Post-construction · Commercial cleaning · Pressure washing · Something else (skip if opened from a service card; open with "Post-construction, got it. How big is it?")
  2. "About how big?" — chips: Under 2,000 sq ft · 2,000–10,000 · Over 10,000 · Not sure (free text accepted)
  3. "When do you need it?" — chips: This week · Next week · Pick a date (opens native `<input type="date">`) · Flexible
  4. Recap bubble: "Post-construction, 2,000–10,000 sq ft, next week." then "Fastest is a quick walkthrough. Want to book one, or just call?" — chips: **Book a walkthrough** (red fill) · **Call 415-678-6348** (`tel:`)
  5. Book: ask "Name and best number?" in one two-field form (name, phone; validate 10 digits / 11 starting with 1, no repeated digits). Then "Got it. We'll call you today to set the time." + chip "Call now instead". Submit target to be decided (email via form endpoint); until wired, it shows the call option and says so honestly.
- Keyboard handling, focus trap, Esc, focus return exactly as section 1. Answers kept in `sessionStorage` so an accidental close resumes.

---

## 6. Layout summary
- **Phone 390:** gutter 20, single column, sticky bar with call icon + quote pill, hero buttons full width, cards stacked, steps vertical, contact stacked. Add a bottom safe-area spacer. No floating action button: the bar already carries both actions.
- **Desktop ≥900:** gutter 40, max 1120, hero 2-col, services 3-col, steps 4-col, contact 2-col, chat docked right 440px.

## 7. Accessibility
- Contrast: body ≥ 7:1 (`--ink-2` on black), nothing below `--ink-3` (5.3:1). Red text only as `--red-text` (6.3:1); white on `--red` buttons 4.9:1. Check glass cards against the brightest thing behind them.
- Tap targets ≥ 44×44 everywhere (chips 44 tall, close 44, phone icon 44); 8px minimum between targets.
- Focus: `:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }` and on red buttons a white ring with a 2px black gap (`box-shadow: 0 0 0 2px #000, 0 0 0 4px #fff`). Never remove outlines without a replacement.
- Skip link "Skip to services" first in tab order. Landmarks: `header`, `main`, `section[aria-labelledby]`, `footer`.
- Chat log `role="log" aria-live="polite"`; typing bubble `aria-label="Typing"`; chips are real `<button>`s; the logo animation `aria-hidden` with `<title>` on the static mark.
- Phone number always a real `tel:` link with the digits as visible text.
