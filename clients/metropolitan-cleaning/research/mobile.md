# Mobile research: SF commercial / post-construction cleaning site

Researched 2026-12-05. Labels: [F] fact with source, [I] reasonable inference, [S] speculation.
Caveat: I read sites' HTML and docs, not a real 390px phone. Sticky/thumb behavior on the example sites was not checked on a device unless the source says so.

## The question
What makes a cleaning/trade site convert on a phone for a GC or property manager on a job site, and which "alive" patterns are safe on iOS Safari in late 2026 with Vite + React + Three.js?

---

## A) Trade sites on phones

| Site | What works | What to skip |
|---|---|---|
| [Stratus Building Solutions](https://www.stratusclean.com/) (commercial janitorial) | "Request a Free Quote" in hero, header and footer. Services as a 10-item text grid, facility types as image cards (Offices, Gyms, Healthcare). Green Seal GS-37, "fully insured" [F] | 7-field form incl. "how did you hear" dropdown (11 options) and a franchise option mixed into the buyer form. No phone number in page content [F] |
| [Molly Maid](https://www.mollymaid.com/) (cleaning) | Two CTAs side by side: "Request a Free Quote" + "Call Us". Promises an estimate "in under 2 minutes". ZIP first with "Use My Location". Named guarantee, 44-point checklist, background-checked staff [F] | No instant price, just a handoff to a local office [F] |
| [Lawn Love](https://lawnlove.com/) (lawn, best-in-class quote) | Address + name + phone, then "See My Price": instant price from satellite mapping. Pay after the job. Free redo guarantee [F] | Big review/press counts only work because they're real (700k+ reviews) [F]. Don't imitate the numbers |
| [Roto-Rooter](https://www.rotorooter.com/) (plumbing) | "Schedule Service" + tappable phone number together in the top bar and hero. Plain trust lines: no extra night/weekend charge, same-day, since 1935 [F] | App-download banner on top eats phone space [F]; reviews block showed "Loading" when fetched [F] |
| [Clean Fellas](https://cleanfellasinc.com/) (pressure washing) | Before/after photos *and videos* gallery, live Google review feed, "Request Quote" button [F, via [Jobber](https://www.getjobber.com/academy/pressure-washing/pressure-washing-websites/)] | |
| [PSI Pressure Washing](https://pressurewashingnewjersey.com/) | Phone number at top of every page, guarantee repeated on several pages [F, via Jobber] | |
| [Rinse Prince](https://www.callrinseprince.com/) | "Get a quote" + "Schedule now" in one consistent accent color site-wide [F, via Jobber] | |

Post-construction specific (no single model site found):
- Buyers think in phases: rough clean, final clean, sometimes touch-up; final happens after punch list, before walkthrough [F] ([Angi](https://www.angi.com/articles/who-cleans-up-after-construction.htm), [ServiceMaster](https://www.servicemasterclean.com/clean-blog/post-construction-cleaning/post-cleaning-construction-tips-for-a-spotless-turnover/)).
- Sub-focused pages sell "works around the GC's schedule / coordinates with the super" [F] (search summary of vendor pages; vendor claims).
- One vendor quotes ~$0.10/sqft rough vs ~$0.75/sqft final [F that one vendor says it, not a benchmark] ([zters](https://www.zters.com/blog/?p=9679)). HomeAdvisor SF range $330-$876, probably residential and dated [F/I] ([HomeAdvisor](https://www.homeadvisor.com/tloc/San-Francisco-CA/Post-Construction-Clean-up)).

Patterns that repeat across the good ones [I unless noted]:
- Quote + Call always paired, always reachable. Hook Agency's audit of contractor sites: tiny buried phone numbers, buttons that shrink on mobile, no sticky call bar, numbers not click-to-call [F] ([Hook Agency](https://hookagency.com/blog/home-services-mobile-ux-mistakes/)).
- First field is cheap (ZIP / address), contact details come last.
- Trust = specific promises (guarantee, insured, what's on the checklist), not adjectives.
- Before/after is the strongest proof in cleaning and washing; video beats stills when available.

Mistakes to avoid:
- 10-12 services + sliders + promos above the fold [F] (Hook Agency).
- Long forms before any commitment: full address, long description, multiple dropdowns [F] (Hook Agency). Stratus's "how did you hear" dropdown is the classic example.
- Mixing audiences in one form (Stratus puts franchise buyers next to customers) [F/I].
- Fake-looking counters: Molly Maid's "0/5 rating" widget rendered empty when fetched [F]. Empty or unverifiable stats hurt more than none [I].
- Top banners (app install, promos) pushing the CTA down on a phone [I].
- "53% abandon after 3s" is everywhere but traces to an old Google/DoubleClick stat; treat as directional, not current [I].

---

## B) "Alive but fast" patterns, iOS Safari status

### Support status (checked Dec 2026)
- **CSS scroll-driven animations (`animation-timeline: scroll()/view()`)**: shipped in Safari 26.0 (Sept 2025) [F] ([Safari 26 notes](https://developer.apple.com/documentation/safari-release-notes/safari-26-release-notes), [WebKit guide](https://www.webkit.org/blog/17101/a-guide-to-scroll-driven-animations-with-just-css/)). 26.5 fixed view-timeline progress near 0%/100% and pause bugs [F] ([WebKit 26.5](https://webkit.org/?p=17938)). Gotcha: `animation-timeline` must come *after* the `animation` shorthand [F]. Firefox still not production [F, per [guide](https://camoa.github.io/dev-guides/css/modern-css/scroll-driven-animations)]. Wrap in `@supports`, keep effects decorative.
- **View Transitions**: same-document and cross-document supported on iOS Safari 18.2+ [F] ([caniuse](https://caniuse.com/cross-document-view-transitions), [Chrome docs](https://developer.chrome.com/docs/web-platform/view-transitions)). For a React SPA, `document.startViewTransition` is fine with a no-op fallback.
- **`svh`/`lvh`/`dvh`**: Safari 15.4+ [F] ([web.dev](https://web.dev/blog/viewport-units)). Use `svh` for hero height (no jump, fits with toolbars showing), `dvh` only for full-screen sheets/overlays; `dvh` updates in steps while toolbars move [F], so it can jitter on scroll [I].
- **Haptics**: `navigator.vibrate` is not supported on iOS [F] ([caniuse](https://caniuse.com/mdn-api_navigator_vibrate), [Apple forum](https://developer.apple.com/forums/thread/760504)). Workaround: clicking a label for `<input type="checkbox" switch>` fires the system tap (Safari 17.4 or 18, sources disagree) [F] ([SWM](https://swmansion.com/blog/haptic-feedback-on-the-web-why-the-web-deliberately-refuses-to-be-as-tactile-as-native-apps), [WebKit bug](https://bugs.webkit.org/show_bug.cgi?id=285120)). It's a hack Apple could close [F]. Use it at most on "Send quote" and lean on visual press states (scale 0.97, darker fill, ~100ms) [I].
- **Safari 26 bottom bar**: Liquid Glass bar is floating, translucent, not full-width; fixed content shows through it [F] ([MacRumors](https://www.macrumors.com/guide/ios-26-safari-features/), [WebKit bug](https://bugs.webkit.org/show_bug.cgi?id=297779)). Devs reported fixed `bottom:0` bars drifting ~10px on scroll in 26.0; Apple fixed a bottom-gap bug in 26.1 [F] ([Apple forum](https://developer.apple.com/forums/thread/800798)). Test the sticky bar on a real iPhone on 26.x.

### Patterns
- **Sticky bottom action bar vs top bar**: bottom is in thumb reach and is where the trade sites' "call + quote" pair belongs [I]. On iOS 26 it sits right above Safari's floating bar, so: `padding-bottom: calc(12px + env(safe-area-inset-bottom))`, `viewport-fit=cover` in the meta tag ([MDN env()](https://developer.mozilla.org/en-US/docs/Web/CSS/env)), opaque-ish background so the glass bar over it stays readable [I]. Keep the top bar minimal (logo + one icon).
- **Scroll reveals / pinned sections**: NN/g found scrolljacking hurts control, discoverability and task success, worst for task-focused users and when text must be read mid-effect [F] ([NN/g](https://www.nngroup.com/articles/scrolljacking-101/)). A GC with a phone is task-focused. So: fade/slide-in on native scroll = fine; one short pinned section (≤ ~150svh) max; never change scroll speed [I].
- **Apple-style product pages**: pinned stage in a 200-500vh container, scroll mapped to a canvas frame sequence or video; Apple swaps in a single fallback image on weak setups [F, third-party analysis] ([CSS-Tricks](https://css-tricks.com/?p=308477)). Frame sequences are heavy; skip for this site [I].
- **Bottom sheets / swipe-to-dismiss**: the quote chat should be a sheet with a grab handle, drag down to close, Esc/backdrop close, focus trapped. Vaul, the usual React pick, is now marked "This repo is unmaintained" [F] ([GitHub](https://github.com/emilkowalski/vaul)); shadcn moved its Drawer to Base UI [F] ([shadcn](https://ui.shadcn.com/docs/components/aria/drawer)). Pick Base UI's drawer or a small hand-rolled sheet [I].
- **Horizontal snap carousels**: CSS `scroll-snap-type: x mandatory` with cards ~85% width so the next one peeks [I] ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/scroll-snap-type)). Good for services and job photos; add dots or a count so people know there's more.
- **Before/after slider**: native `<input type="range">` driving `clip-path` on the top image = keyboard and screen-reader friendly with little JS [F] ([Cloud Four](https://cloudfour.com/thinks/building-an-accessible-image-comparison-web-component/), [Stoumann](https://dev.to/madsstoumann/accessible-image-compare-one-line-of-javascript-3gn4)). On a phone, a horizontal drag inside vertical scroll can fight the page; `touch-action: pan-y` on the slider lets vertical scroll pass through [I].
- **3D logo on phones**: cap DPR at ~1.5-2 (`Math.min(devicePixelRatio, 2)`) [F as common advice] ([three.js manual](https://threejs.org/manual/en/responsive), [R3F scaling](https://r3f.docs.pmnd.rs/advanced/scaling-performance)). Render on demand / stop the loop when off screen (IntersectionObserver) and when the tab is hidden (`visibilitychange`) [I; R3F docs say demand mode saves battery F]. Lazy-load three.js after first paint so it doesn't hit LCP; show a static PNG/SVG of the logo first, swap in 3D when ready, keep the PNG if WebGL fails or reduced motion is on [I].
- **prefers-reduced-motion**: stop the spin, drop reveals to plain fades or none ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)).
- **Award-site tier** (Awwwards 2025 SOTY looks like Lando Norris by OFF+BRAND [I from listing pages, unconfirmed] ([Awwwards](https://www.awwwards.com/inspiration_search/winner_category_product/))): heavy WebGL and custom cursors. Good for mood, wrong for a job-site buyer [I].

### Core Web Vitals targets (mobile, 75th percentile)
- LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1 [F] ([web.dev](https://web.dev/articles/vitals)).
- Risks for this stack [I]: three.js bundle blocking LCP (fix: lazy import), big hero photos (fix: AVIF/WebP, `fetchpriority="high"` on the one hero image), sheet opening janky on cheap Android (fix: transform/opacity only), sticky bar causing CLS (fix: reserve its height from first paint).

---

## Top 10 things to build into this site (ranked)

1. Sticky bottom bar, always visible: "Call" + red "Get a quote", 48px+ tall, padded with `env(safe-area-inset-bottom)`, tested on iOS 26 Safari.
2. Quote sheet that opens from the bottom: project type first (Rough / Final / Touch-up / Recurring commercial), then sqft range, city/ZIP, date needed, then name + phone. 5-6 taps, no dropdowns, drag down to close.
3. Show a ballpark range at the end only if the owner signs off on real per-sqft numbers; otherwise say "Quote by text within X hours" and keep that promise.
4. Real before/after slider (range input + clip-path) on 3-5 actual SF jobs, captioned with job type and sqft. No stock photos.
5. "Built for GCs" strip in plain words: works around your schedule, phase cleans, punch-list ready for walkthrough, after-hours OK (only what's true).
6. Proof block with checkable facts only: license/insurance (COI on request), bonded if true, years in business, a few named clients or Google reviews linked to the source. No made-up counters.
7. Services as a horizontal snap carousel of glass cards with the next card peeking; tap opens the quote sheet pre-filled with that service.
8. 3D logo that loads after first paint, DPR capped, pauses off screen / tab hidden, static image fallback, stops spinning with reduced motion.
9. Hit CWV on a mid Android: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1. Hero in `svh`, images AVIF/WebP, three.js lazy, sticky bar height reserved.
10. Light, native-scroll reveals via CSS `animation-timeline: view()` inside `@supports`, plus visual press states (scale + tint) on every button; no scrolljacking, at most one short pinned section.
