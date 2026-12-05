# Metropolitan: design critique

Reviewed against a GC holding a phone on a job site, and an owner who wants Apple and hates fluff. The base is solid: black, one red, glass, real art, short copy. Most of what's below is about honesty, trimming, and making the first screen and the chat end feel finished.

Ranked, most important first. P1 = fix now, P2 = worth doing, P3 = nice.

---

## 1. P1. The chat end makes it sound sent when it isn't (phone-7-chat-done)
**Wrong:** The flow says "Book a walkthrough", then the summary shows "Walkthrough: Mon, Dec 7, 8–10am" and the input reads "All set". Nothing has been sent. A GC who closes the sheet here thinks he's booked.
**Why:** This is the one place the site could read as a false promise. The owner gets no message, and the GC gets no call.
**Fix:**
- Final bubble: "Not sent yet. Tap Send by text and it goes from your phone to ours. We'll call to confirm the time."
- Summary row label: `Walkthrough` → `Asked for`. Value stays "Mon, Dec 7, morning".
- Hide the composer bar once `finished` (`.composer { display: none }`). If you keep it, the placeholder should be "Tap Send by text above", not "All set". "Start over" moves under the summary as a quiet text link (15px, `--ink-3`).
- After the sms: link is tapped, swap the bubble to "Sent? We'll call you. Nothing came through? Call 415-678-6348." (you can't detect a real send, so word it as a question).

## 2. P1. "Book a walkthrough" promises a booking (phone-6-chat-mid)
**Wrong:** There's no calendar behind this, just a request.
**Fix:** Route step copy: "Got it. We price after a quick look at the site. Pick a time or call?" Chips: `Pick a time` (red) / `Call now`. In flow.ts `route` regex already catches "call", so the chip rename is safe.

## 3. P1. Verify the text line can receive SMS, and confirm process claims with the owner (phone-7, phone-3, desktop-2)
**Wrong:** "Send by text" goes to `sms:+14156786348`. If that number is a landline or VoIP without SMS, every request quietly disappears. Also these lines are claims about how they work that are not in research/site.md: "Planned around SF storm-drain rules" / "We plan each job around that", "Quote after a walkthrough", "You check the work with us before we call it done", "timed to your schedule".
**Why:** Rule is real facts only. These sound true, but they're our guesses.
**Fix:** One message to the owner: (a) does 415-678-6348 get texts? (b) yes/no on each of the four lines. If the SMS answer is no, make `Call` the red button on the summary and demote text to "Copy details". Cut any line he doesn't confirm.

## 4. P1. Hide the empty photo section until there are photos (phone-2-full, desktop-2-full)
**Wrong:** "Our crew, our jobs. Real photos only. They're on the way." over 3 big dashed empty boxes. On desktop it's the biggest block on the page.
**Why:** For an older, direct owner, empty boxes read "unfinished site". For a GC, it reads "no work to show".
**Fix:** Gate the section in App.tsx behind `content.photos.length > 0`. Keep the markup and slots, just don't render them. Nav gets no "Work" link until then.

## 5. P1. First phone screen: the logo eats it, and the quote CTA shows up twice (phone-1-hero)
**Wrong:** The 3D badge is ~210pt tall, so the headline starts at ~370pt. "Get a quote" shows in the nav AND as the hero button, and the phone icon in the nav AND as the hero Call button. That's four CTAs in one screen.
**Fix:**
- Phone logo stage: `height: min(34vh, 240px)` → aim for ~170pt tall, `margin-bottom: 20px`. The headline should sit near y ≈ 300pt.
- Phone nav: drop the red "Get a quote" pill (`@media (max-width: 899px) { .bar .btn-red { display: none } }`) and keep the 44pt phone circle. The hero buttons do the job, then the dock takes over.
- The nav wordmark next to a tiny copy of the same badge is redundant. On phone, show the small badge only after the hero logo scrolls off (see #18).

## 6. P1. Dead black gap between hero and Services (phone-2-full, phone-3-services, desktop-2-full)
**Wrong:** ~150pt of empty space under the status line, plus the 72pt section padding, means ~220pt of pure black on phone (more on desktop: hero min-height leaves ~250px of nothing).
**Fix:** Hero: drop `min-height: 100svh` (or whatever's stretching it) on phone and use `padding-bottom: 48px`. Services `.section` top: `padding-top: 56px` on phone. On desktop, hero `min-height: auto; padding: 120px 0 96px`.

## 7. P1. Chat ending asks for a phone number the text already carries (phone-7-chat-done)
**Wrong:** On the text route the owner gets the GC's number from the SMS itself. "Best number to confirm?" is a wasted step, and the one most likely to make someone quit.
**Fix:** When `canText`, skip `phone` (`name` → `done`). Keep it when the visitor can't text (desktop), and there the step can say "Best number to call you back?" Also merge in company: name step asks "Your name and company?" with placeholder "Mike, Bayline Builders". GCs always lead with company, and the owner will want it.

## 8. P2. Chat questions: tighten for how GCs talk (phone-5, phone-6, flow.ts)
Step by step:
- `job`: "Hi. What's the job?" Fine. Drop "Hi." if you want it more direct ("What's the job?").
- `detail` (post): "Which phase?" Good. Chip "Touch-up before move-in" is the widest chip and wraps the grid; make it "Touch-up".
- `size`: "Roughly how big?" Good. Chip `Bigger` → `50,000+ sq ft`.
- `where`: chips `San Francisco` / `Elsewhere in the Bay Area`. The site says "up to 100 miles around SF", which goes past the Bay. Change the second chip to `Outside SF`. Keep typed address as the main path.
- `when`: for post-construction, ask "When's the deadline? Walkthrough or move-in." Chips: `This week` / `Next 2 weeks` / `This month` / `Just bidding`. "Just bidding" is how a GC says "just planning".
- `time`: "Morning or afternoon?" then shows four slots, which doesn't match. Use two chips: `Morning (8–12)` / `Afternoon (1–5)`. Less false precision for a request.
- Order is right for a GC: what, how big, where, when, then contact. Keep it.

## 9. P2. "Call" when they're closed goes to voicemail without warning (phone-6, phone-1)
**Fix:** When closed, the route chip reads `Call (opens Mon 8am)`. The hero status line changes from "Closed now. Opens Monday at 8am / Quote requests still go through." to "Closed now. Opens Monday at 8am. Text a quote anytime." The current second line is vague ("go through" to where?).

## 10. P2. Muddy disabled Send button (phone-5, 6, 7)
**Wrong:** Disabled send is dim maroon. It looks broken, and it puts red on screen that isn't a call to action.
**Fix:** `.send:disabled { background: rgba(255,255,255,.08); color: var(--ink-3); }`. Turn it red only when there's a draft, with a 150ms background transition.

## 11. P2. Empty chat top half (phone-5-chat-start)
**Wrong:** The first question sits at the bottom with ~900pt of near-black above it, and faint ghost shapes bleed through the blur. Thumb-friendly, but it looks like a loading state.
**Fix:** Raise the sheet backdrop to `rgba(10,10,14,.92)` so nothing shows through. Pin a small quiet header block at the top of the log: the 3D logo still (48px) + "Metropolitan. We reply on weekdays, 8–5." in `--ink-3` 14px. It reads like an iMessage contact card, a real fact and not a mascot.

## 12. P2. Section headline "Three things, done right." is template copy (phone-3, desktop-2)
**Fix:** "What we clean." Short, plain, no slogan. Matching tone elsewhere: "How a job runs." stays.

## 13. P2. "Four things and we can quote it." reads awkwardly, and its order fights the chat (phone-2, desktop-2)
**Wrong:** The grammar stumbles, and the list order (Address, Sq ft, Phase, Date) differs from the chat order (Phase, Size, Where, When).
**Fix:** Headline: "Send four things. Get a price." Sub: "Plans help if you have them." (cut "Send these and we can price it or set the walkthrough"). Reorder the list to Phase, Square footage, Address, Target date so it previews the chat exactly. Button: "Start a post-construction quote" → "Start the quote".

## 14. P2. "Two minutes" vs "about a minute" (phone-2 step 1, phone-5 header)
**Fix:** Pick one. Step 1 text: "Type, size, place and date. About a minute in the quote chat, or call."

## 15. P2. Phone service carousel hides 2 of 3 services (phone-3-services)
**Wrong:** The peek is ~26pt and shows only "Com…". A GC skimming may never learn they pressure wash. With three items, swiping costs more than scrolling.
**Fix (my pick):** Stack the three cards vertically on phone, `gap: 16px`, and drop the dots. Art band drops to `aspect-ratio: 16/9` so each card is ~420pt. **Alternative if you keep the carousel:** card width `calc(100% - 56px)` so the peek is ~40pt with a readable title, and give the dots a 44×24 hit area (`padding: 8px 18px` on each dot button).

## 16. P2. Card art seam: black art band on a navy card (phone-3, desktop-2)
**Wrong:** The render sits on pure #000, then a hard edge cuts to the navy glass body. It looks like a pasted image.
**Fix:** Fade the art into the card: `.card-art::after { content:''; position:absolute; inset:auto 0 0; height:40%; background: linear-gradient(to bottom, transparent, rgba(var(--navy), .22)); }`, or re-render with a transparent background and let the glass show through. Same for the sheet header art (phone-4).

## 17. P2. Small body text for this audience (phone-3, desktop-2)
**Wrong:** Card bullets and "What's included" are 15px `--ink-2`. Desktop card body is ~14px.
**Fix:** `.dot-list, .card-more { font-size: 16px }`, `.dot-list { gap: 8px }`. Summary `dl` 15px → 16px with `row-gap: 10px`. Contrast is fine. It's size that the owner's eyes will notice.

## 18. P2. Make the logo feel alive without a screensaver spin (phone-1, desktop-2)
**Wrong:** A flat text badge doing full turns goes edge-on, and the name is unreadable for half of each turn. It reads like a demo.
**Fix:** Swap the idle spin for a slow yaw sway: `rotation.y = sin(t * 2π / 14s) * 0.35 rad` (±20°), plus `rotation.x = sin(t / 9s) * 0.05`. Keep the drag-to-spin with momentum (that part's good), and ease back to the sway after release. Then scroll-link it: as the hero leaves, scale the canvas 1 → 0.3 and fade, while the nav badge fades in (one IntersectionObserver with thresholds 0–1, or `animation-timeline: view()` with a static fallback). The logo "moves into" the bar, like Apple's large-title collapse.

## 19. P2. Duplicate facts in Contact (phone-2, desktop-2)
**Wrong:** "Right now: Closed" repeats the hero status. "In business: 25+ years" repeats the eyebrow. research/site.md flags their own site saying "25+", "over two decades" and "25 years" in different places.
**Fix:** Contact rows: Hours, Based in, Service area. Drop "Right now" and "In business". Keep "25+ years" only in the hero eyebrow, and confirm the number with the owner in the same message as #3.

## 20. P2. The service sheet ends under the dock (phone-4-service-sheet)
**Wrong:** "Restrooms and floors" runs under the Call / Get a quote dock, and the sheet has no end-of-content CTA of its own.
**Fix:** Sheet body `padding-bottom: calc(96px + env(safe-area-inset-bottom))`. Add a last block: "Need this phase?" + red `Get a quote` that opens the chat preset to that service and phase. Hide the page dock while a sheet is open; it's two layers of the same buttons.

## 21. P3. "How it works" could show progress (phone-2, desktop-2)
**Fix:** Phone: a 1px vertical hairline joins the four red numbers, and it fills red from top to bottom as the list scrolls through (`animation-timeline: view(); animation-range: entry 20% cover 60%`, with a static hairline fallback). Desktop: the same on the existing horizontal line. Calm, and it actually says "sequence".

## 22. P3. Status dot should mean something (phone-1)
**Fix:** Open: `#30d158` dot with a 2.4s soft opacity pulse (1 → .45). Closed: static `--ink-3`. Not red. Red is for actions only. Recompute every minute so it flips at 8am/5pm without a reload. No pulse under `prefers-reduced-motion`.

## 23. P3. Summary card could assemble, not appear (phone-7)
**Fix:** Stagger each `dt/dd` row in at 40ms steps (`--d: i * 40ms`, same `bubble-in`), then the Send button last with a 1.02 → 1 scale settle. It feels like the request is being written for them. No sound, no confetti.

## 24. P3. Desktop hero is lopsided (desktop-2-full)
**Wrong:** The logo is small, floating right, and the text block sits high with air under it.
**Fix:** Grid `grid-template-columns: 1.1fr 1fr; align-items: center`, logo stage `height: 420px`. Desktop status line: put "Quote requests…" on its own line like phone; inline, it reads as one run-on.

## 25. P3. Footer is a dead end
**Fix:** One line: "Metropolitan Commercial Cleaning INC · San Francisco · 415-678-6348" with the number tappable, 14px `--ink-3`, `padding: 32px 0 calc(32px + env(safe-area-inset-bottom) + 76px)` so the dock never covers it.
