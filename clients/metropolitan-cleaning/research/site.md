# Metropolitan Cleaning: current site audit

Fetched 2026-12-05. All 7 pages loaded: `/`, `/about`, `/services`, `/services/commercial-services`, `/services/pressure-washing`, `/gallery`, `/contact`. No other internal pages are linked in the nav or footer.

Labels: **fact** = the site says it. **inference** = my read of it.

## Facts

- **Name:** "Metropolitan Commercial Cleaning INC" (header, title, footer, all pages). Some copy writes it "Metropolitan Commercial Cleaning INC." with a trailing period. (fact)
- **Second brand:** the social handles and directory listings use "Curbside Solutions" (fact, home page footer links). Ask the owner which name is current.
- **Phone:** 415-678-6348, linked as `tel:+1415-678-6348`, on every page. (fact)
- **Location:** "San Francisco, CA", with no street address. (fact, every page)
- **Service area:** "businesses across the metropolitan area" (every page). Contact page: "we cover 100 Miles Around San Francisco, CA". The "view locations" text there isn't a working link. (fact, /contact)
- **Hours:** "Monday - Friday 8:00 AM - 5:00 PM". (fact, every page)
- **Years claims, which don't match each other:**
  - "25+ Years of Experience" (/)
  - "over two decades of unrivaled experience" (/)
  - "Leveraging 25 years of experience" (/services/commercial-services)
  - "a trusted leader in professional cleaning services for years" (footer blurb on every page, with no number)
- **License, insured, bonded:** not stated anywhere. (fact)
- **Owner, team, certifications:** not stated. (fact)
- **Mission (/about, /):** "Our mission is to deliver top-tier commercial cleaning services, fostering cleaner, healthier environments."
- **Vision (/about):** "To redefine the standards of commercial cleaning through innovative solutions, exceptional service…" It also says "businesses globally", which is filler for a local SF company.
- **Methods claim (/about):** "advanced cleaning techniques and eco-friendly products". No products are named. (fact)
- **Taglines:** "Bringing shine to your business and your home." (appears twice on /), "Specialists in pressure washing" (header), "The solution for a flawless exterior." and "Refresh your curb appeal today" (/about, /), "Fair pressure, brilliant results. Guaranteed reliability." (/about)
- Footer says © 2026. (fact)

## Services

Only two services are listed (/services, /, nav):

1. **Commercial Services** (/services/commercial-services). Short card text: "Experience the unparalleled standards of cleanliness with Metropolitan Commercial Cleaning INC." The full page adds "meticulous attention to detail and customized solutions", "Leveraging 25 years of experience, we bring proficiency and reliability to every job, big or small", "more than just a cleaning service- you get a committed partner" and "a spotless, professional environment that impresses every time." It names no tasks: no offices, floors, restrooms, janitorial or schedules.
2. **Pressure Washing** (/services/pressure-washing). Short card text: "Experience the unparalleled quality of Metropolitan Commercial Cleaning INC Pressure Washing service." The full page adds "specialized techniques and advanced equipment ensure a deep, thorough clean", "extended longevity for your surfaces" and "Our professional, reliable team is committed to delivering top-notch service that exceeds expectations". It names no surfaces: no sidewalks, facades, parking lots or graffiti.

## Contact

- **Phone:** the only working direct channel. "Call Us Now" buttons appear 3-4 times per page. (fact)
- **Email:** the site hides its addresses behind Cloudflare email protection. I decoded the two addresses (each appears twice on /contact):
  - Two addresses decoded from the page. Kept in `private/contacts.md` (gitignored), not here.
- **Contact form:** none on any page. (fact)
- **Map:** none embedded. (fact)
- **Social links** (header and footer, every page): YouTube `@CurbsideSolutions`, Pinterest `/metropolitancommercialcleaning/`, TikTok `@curbside.solution`, Instagram `@curbsidesolutions6`.
- **Review and directory links (/ footer):**
  - The "Google My Business" and "Write A Review" buttons both point to `/`. They're dead placeholders.
  - Porch, Manta, MerchantCircle and Houzz are linked. Porch, Manta and MerchantCircle are listed under "Curbside Solutions". The Houzz link is a generic `webuser-371219671` profile.
  - There is no Yelp link.

## Media

- **Logo:** `whiteLogo.gif` on Firebase Storage. This is the only real brand asset. (fact)
- **Gallery (/gallery):** 15 grid images plus 6 footer thumbnails. Every one is the same `PlaceholderBlur.webp`, with alt text "gallery-0" to "gallery-14". **There are zero real photos.** (fact)
- **Service cards, about banner and values images:** the same blur placeholder. (fact)
- **Home page:** 2-3 Firebase images in a "Stock/Cleaning" folder, which are generic stock cleaning shots (inference from the folder name and the alt text "image").
- **Video:** none embedded. There's only the YouTube channel link. (fact)
- **Inference:** there are no real crew or job photos anywhere. The rebuild needs the owner to supply photos, or should pull them from the social accounts if they're the same business.

## Missing

- **Post-construction cleanup:** not mentioned on any page. (fact)
- **Specific task lists:** none for either service. (fact)
- **License, insurance and bonding:** not stated. (fact)
- **Street address and map:** neither is given. (fact)
- **Contact options:** there's no contact form and no quote request. (fact)
- **Reviews:** no testimonials, review counts or working Google review link. (fact)
- **Clients and proof:** no client types, property types or before/after photos. (fact)
- **Pricing:** none, not even "free estimate". (fact)
- **Spanish or other language:** none. (fact)

## Copy problems

- **Two brands:** Metropolitan Commercial Cleaning INC vs Curbside Solutions. The socials and directories don't match the site name.
- **Positioning conflict:** the header says "Specialists in pressure washing" and the About hero says "flawless exterior / curb appeal", but the business name and mission are about commercial cleaning.
- **Repetition:**
  - "Welcome to Metropolitan Commercial Cleaning INC, your…" appears 4 times on /.
  - "Experience the unparalleled…" opens both service blurbs.
  - The "trusted leader… for years" blurb repeats on every page.
  - "reliability" appears about 5 times on /about.
  - "With years of experience" appears 3 times on /.
- **Conflicting years claims:** "25+", "over two decades", "25 years" and "for years".
- **Filler with no proof:**
  - "businesses globally"
  - "unparalleled", "unrivaled", "unmatched", "top-notch", "meticulous"
  - "innovative solutions", "absolute peace of mind", "more than just a cleaning service"
- **Vague:** no tasks, no surfaces, no named neighborhoods, and "the metropolitan area" vs "100 Miles Around San Francisco".
- **Broken or placeholder parts:** the review buttons link to `/`, "view locations" isn't a link, and the gallery is all blur placeholders.
- **Accessibility and SEO:** the alt text is useless ("image", "gallery-3").

## Sources

- https://metropolitancleaninginc.com/
- https://metropolitancleaninginc.com/about
- https://metropolitancleaninginc.com/services
- https://metropolitancleaninginc.com/services/commercial-services
- https://metropolitancleaninginc.com/services/pressure-washing
- https://metropolitancleaninginc.com/gallery
- https://metropolitancleaninginc.com/contact
