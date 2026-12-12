// Demo data for the leads tool. Invented people and businesses; public repo, nothing real.
import type { Lead, PortalUser, Trade } from '../types';
import { getLang, tr } from '../lang';

/** Weekly lead caps (Keani 2026-12-08), dripped out each morning instead of all at once. */
export const LEAD_CAPS = { jack: { week: 25, perMorning: 5 }, jacques: { week: 75, perMorning: 15 } } as const;

/**
 * What kind of place a lead is: people who send work your way, local spots, or buildings. The Lead type has no
 * field for it, so "Find me customers" filters with this map.
 */
export type LeadKind = 'referrers' | 'local' | 'buildings';

export const LEAD_KINDS: Record<string, LeadKind> = {
  'lead-bernal-pack': 'referrers', 'lead-wag-loft': 'referrers', 'lead-quarry-vet': 'local', 'lead-dolores-flats': 'buildings',
  'lead-good-sit': 'referrers', 'lead-noe-strollers': 'referrers', 'lead-sunny-den': 'referrers', 'lead-kibble-kettle': 'local',
  'lead-lucky-leash': 'referrers', 'lead-hayes-commons': 'buildings', 'lead-crumb-paw': 'local', 'lead-pacific-pups': 'referrers',
  'lead-mission-bay-lofts': 'buildings', 'lead-tail-end': 'referrers', 'lead-twin-peaks-vet': 'local',
  'lead-clean-key-realty': 'referrers', 'lead-clean-baker-pm': 'referrers', 'lead-clean-fern-dental': 'local',
  'lead-clean-alamo-court': 'buildings', 'lead-clean-ridge-cowork': 'local',
  'lead-yard-stage-co': 'referrers', 'lead-yard-corner-bistro': 'local', 'lead-yard-cypress-hoa': 'buildings',
  'lead-yard-hill-realty': 'referrers', 'lead-yard-park-flats': 'buildings',
  'lead-fix-door-realty': 'referrers', 'lead-fix-oak-pm': 'referrers', 'lead-fix-ink-cafe': 'local',
  'lead-fix-linden-apts': 'buildings', 'lead-fix-pine-studio': 'local',
};

/** 6 AM on a morning relative to today. Today's batch is never in the future, so it always shows. */
function morning(daysFromToday: number) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  d.setHours(6, 0, 0, 0);
  if (daysFromToday === 0) return new Date(Math.min(d.getTime(), Date.now() - 60_000)).toISOString();
  return d.toISOString();
}

type Seed = Omit<Lead, 'status' | 'releasedAt'>;

// In release order: five per morning, matching Jack's drip (today, tomorrow, the day after).
const SEEDS: Seed[] = [
  {
    id: 'lead-bernal-pack',
    name: 'Rosa Delgado', business: 'Bernal Pack Walks', phone: '(415) 555-0142', distanceMi: 1.2,
    why: 'Walks 30 dogs a week and has no groomer to send owners to.',
    summary: 'Two-person dog walking crew on Bernal Hill. Group walks in the morning, solo walks after 2. Her clients are busy couples who never have time to drive to a groomer.',
    bestTime: 'After 1 PM, between walks',
    callScript:
      "Hi Rosa, this is Sam from Bright Paws, the mobile groomer. You asked me to try you back this afternoon.\n\nYour clients already trust you with their dogs. A lot of them probably need a bath and nails too, and I come to the curb in a van, so nobody loses a Saturday.\n\nWould you be up for handing out a few cards? Anyone you send gets $10 off, and I'll send you $10 a booking as a thank-you.\n\nIf she says maybe: \"No pressure. Can I drop a few cards by on Thursday?\"",
    emailLine: "Your walkers already know which dogs are due for a bath. I'd love to be the groomer you send them to: I come to the curb, and your clients get $10 off.",
  },
  {
    id: 'lead-wag-loft',
    name: 'Marcus Chen', business: 'The Wag Loft Daycare', phone: '(415) 555-0117', distanceMi: 2.4,
    why: 'Forty dogs a day, no bath service, and owners ask for one every week.',
    summary: 'Indoor doggy daycare in the Mission, open 7 to 7. Big drop-off rush in the morning, quiet midday. No grooming on site.',
    bestTime: '11 AM to 1 PM, after drop-off',
    callScript:
      "Hi Marcus, this is Sam with Bright Paws Mobile Grooming. I'll be quick, I know mornings are wild.\n\nI groom out of a van, so I could park outside the Loft one day a week and do baths while the dogs are already with you. Owners pick up a clean dog, and you don't lift a finger.\n\nCould we try one Wednesday and see how it goes?\n\nIf he asks about space: \"I just need a parking spot. Everything else is in the van.\"",
    emailLine: "What if your daycare dogs went home clean once a week? I park my grooming van outside, do baths during the quiet hours, and owners pay me directly.",
  },
  {
    id: 'lead-quarry-vet',
    name: 'Dr. Priya Nair', business: 'Quarry Hill Animal Clinic', phone: '(415) 555-0163', distanceMi: 3.1,
    why: 'Sends post-surgery dogs home with a "no shop visits for two weeks" note.',
    summary: 'Small vet clinic in Glen Park with three vets. They hand out a referral sheet, but no groomer on it comes to the house.',
    bestTime: 'Weekdays 2 to 3 PM, between appointments',
    callScript:
      "Hi, this is Sam from Bright Paws Mobile Grooming. Could I leave a quick note for Dr. Nair, or whoever keeps your referral list?\n\nI'm a mobile groomer, so I go to the house. That helps older dogs and dogs coming back from surgery who shouldn't sit in a busy shop.\n\nI'd love to be on the list you hand out. Can I drop off cards this week?\n\nIf they ask about handling: \"I'm gentle with seniors, and I always check with the owner about anything from the vet.\"",
    emailLine: "For your senior and post-surgery patients: I groom at the curb in a quiet van, no car ride or busy shop. I'd love to be on your referral sheet.",
  },
  {
    id: 'lead-dolores-flats',
    name: 'Janelle Brooks', business: 'Dolores Flats Apartments', phone: '(415) 555-0128', distanceMi: 1.8,
    why: '120 pet-friendly units, and they list "resident perks" on their site.',
    summary: 'Mid-size apartment building near the park with a rooftop dog run. The manager runs a monthly resident event.',
    bestTime: 'Tuesday or Thursday mornings',
    callScript:
      "Hi Janelle, this is Sam from Bright Paws, a mobile dog groomer here in the city.\n\nI saw Dolores Flats is pet friendly. I'd love to offer your residents a grooming day: I park out front once a month, residents book a slot, and nobody has to leave the building.\n\nIt costs the building nothing. Could I set one up for January?\n\nIf she asks about parking: \"I need one spot for about six hours. The van is quiet and self-contained.\"",
    emailLine: "A resident perk that costs you nothing: a monthly grooming day out front. Residents book a slot, and their dogs come back clean without leaving the building.",
  },
  {
    id: 'lead-good-sit',
    name: 'Tom Okafor', business: 'Good Sit Training', phone: '(415) 555-0151', distanceMi: 2.9,
    why: 'Trains nervous puppies whose owners dread their first shop groom.',
    summary: 'One-trainer business running puppy classes in the Inner Richmond, plus home visits. Lots of anxious first-time owners.',
    bestTime: 'Evenings after 6 PM',
    callScript:
      "Hi Tom, this is Sam from Bright Paws Mobile Grooming.\n\nYou work with a lot of nervous puppies, right? A first groom in a loud shop can undo weeks of your training. I do one dog at a time in a quiet van, at their own curb.\n\nWould you want to send your puppy owners my way? I'd do their first groom at a discount.\n\nIf he's interested: \"I could even do a short meet-the-van after one of your classes.\"",
    emailLine: "A loud shop can undo weeks of puppy training. I groom one dog at a time in a quiet van at the owner's curb, and your puppy clients get a first-groom discount.",
  },
  {
    id: 'lead-noe-strollers',
    name: 'Ellie Park', business: 'Noe Valley Strollers', phone: '(415) 555-0174', distanceMi: 0.9,
    why: 'Walks the same 20 dogs every weekday, right on your Thursday route.',
    summary: 'Solo dog walker in Noe Valley with a waitlist. Posts photos of her pack every day, and her clients are very loyal.',
    bestTime: 'Noon to 1 PM',
    callScript:
      "Hi Ellie, this is Sam from Bright Paws. I groom out of a van, and I'm in Noe Valley every Thursday.\n\nYour clients clearly love you. If any of them need a groomer, I could do their dogs right after your walk, so the dog comes home tired and clean.\n\nWant to try it with one or two of them?",
    emailLine: "I'm in Noe Valley every Thursday with my grooming van. I could groom your walk dogs right after your route, so they go home tired and clean.",
  },
  {
    id: 'lead-sunny-den',
    name: 'Andre Whitfield', business: 'Sunny Den Dog Daycare', phone: '(415) 555-0139', distanceMi: 3.6,
    why: 'Just lost their in-house bather and is turning bath requests away.',
    summary: 'Daycare and boarding in Dogpatch. Boarding dogs usually need a bath before going home after a week away.',
    bestTime: '1 to 3 PM',
    callScript:
      "Hi Andre, this is Sam from Bright Paws Mobile Grooming.\n\nI heard you might be without a bather right now. Your boarding dogs probably need a bath before they go home, and I could come by in my van and handle that.\n\nCould I stop by this week and show you the setup?",
    emailLine: "Boarding dogs going home after a week away usually need a bath. I could come by in my grooming van and take that off your plate.",
  },
  {
    id: 'lead-kibble-kettle',
    name: 'Grace Liu', business: 'Kibble & Kettle Pet Supply', phone: '(415) 555-0186', distanceMi: 1.5,
    why: 'Sells shampoo and brushes, but sends grooming questions elsewhere.',
    summary: 'Neighborhood pet supply shop in Cole Valley with a community board by the register and a weekend adoption corner.',
    bestTime: 'Weekday mornings, 10 to 11',
    callScript:
      "Hi Grace, this is Sam from Bright Paws Mobile Grooming.\n\nWhen people ask you about grooming, would you want a mobile groomer to send them to? I'd leave cards by the register, and I'll point my clients to you for food and supplies.\n\nCan I swing by Saturday with some cards?",
    emailLine: "When your customers ask about grooming, I'd love to be who you point them to. I'll send my clients your way for food and supplies too.",
  },
  {
    id: 'lead-lucky-leash',
    name: 'Ben Torres', business: 'Lucky Leash Walkers', phone: '(415) 555-0193', distanceMi: 4.2,
    why: 'Three walkers covering the Outer Sunset, where no mobile groomer works.',
    summary: 'Small walking company near Ocean Beach. Lots of big beach dogs that come home sandy.',
    bestTime: 'After 3 PM',
    callScript:
      "Hi Ben, this is Sam from Bright Paws Mobile Grooming.\n\nI bet a lot of your beach dogs come home full of sand. I groom from a van, so I can do a rinse and brush-out right at the house.\n\nWould your clients be into that? I'd give them $10 off the first one.",
    emailLine: "Your beach dogs probably come home sandy. I can do a rinse and brush-out at the curb, and your clients get $10 off the first visit.",
  },
  {
    id: 'lead-hayes-commons',
    name: 'Victor Sandoval', business: 'Hayes Commons Residences', phone: '(415) 555-0108', distanceMi: 2.0,
    why: 'New 200-unit building with a dog wash room nobody uses.',
    summary: 'Newer building in Hayes Valley with a pet spa room and a concierge who books resident services.',
    bestTime: 'Mondays, late morning',
    callScript:
      "Hi Victor, this is Sam from Bright Paws Mobile Grooming.\n\nI noticed Hayes Commons has a pet spa room. Most residents don't have time to use it. I could run a grooming day there or out front, and your concierge books the slots.\n\nWould you be open to a trial day next month?",
    emailLine: "Your pet spa room could be a real perk: I'd run a grooming day there once a month, and your concierge books the slots for residents.",
  },
  {
    id: 'lead-crumb-paw',
    name: 'Nina Romero', business: 'Crumb & Paw Cafe', phone: '(415) 555-0115', distanceMi: 1.1,
    why: 'Dog-friendly patio packed with regulars every weekend morning.',
    summary: 'Small cafe in the Mission with a dog patio and a treat jar. Hosts a "yappy hour" on the first Sunday of the month.',
    bestTime: 'Weekdays 2 to 4 PM, after lunch',
    callScript:
      "Hi Nina, this is Sam from Bright Paws Mobile Grooming. I've had coffee on your patio with my own dog.\n\nWould you be up for me parking the van at one of your yappy hours? I'd do quick nail trims for your regulars while they have coffee.\n\nIt brings people in and keeps them there a little longer.",
    emailLine: "Quick nail trims at your next yappy hour? I'd park the van outside, your regulars stay for another coffee, and it costs you nothing.",
  },
  {
    id: 'lead-pacific-pups',
    name: 'Leah Grant', business: 'Pacific Heights Pup Walks', phone: '(415) 555-0147', distanceMi: 3.3,
    why: 'Clients pay top dollar and expect everything at their door.',
    summary: 'High-end dog walking service in Pacific Heights. Many clients have doodles that need grooming every six weeks.',
    bestTime: 'Late morning, 10 to noon',
    callScript:
      "Hi Leah, this is Sam from Bright Paws Mobile Grooming.\n\nYour clients sound like they'd love grooming at the door. Doodles every six weeks, no drive, no waiting room.\n\nWould you want to offer it to them? I'd thank you for every booking.",
    emailLine: "Your clients already get door-to-door walks. Door-to-door grooming fits right in, and doodles every six weeks are my specialty.",
  },
  {
    id: 'lead-mission-bay-lofts',
    name: 'Carla Jimenez', business: 'Mission Bay Lofts', phone: '(415) 555-0172', distanceMi: 4.6,
    why: 'Resident newsletter reaches 300 units, about half with pets.',
    summary: 'Large loft building in Mission Bay. The community manager sends a monthly newsletter and loves local vendor spotlights.',
    bestTime: 'Wednesday afternoons',
    callScript:
      "Hi Carla, this is Sam from Bright Paws Mobile Grooming.\n\nI'd love a spot in your resident newsletter. I'd offer Mission Bay Lofts residents $15 off, and I groom right outside the building.\n\nCould I send you a short blurb and a photo?",
    emailLine: "A vendor spotlight for your newsletter: $15 off grooming for residents, done right outside the building.",
  },
  {
    id: 'lead-tail-end',
    name: 'Sofia Mendes', business: 'Tail End Daycare', phone: '(415) 555-0124', distanceMi: 2.7,
    why: "Advertises a spa day add-on they can't keep staffed.",
    summary: 'Daycare in SoMa with a long waitlist. They sell a spa day add-on but struggle to keep a bather.',
    bestTime: '11 AM to 1 PM',
    callScript:
      "Hi Sofia, this is Sam from Bright Paws Mobile Grooming.\n\nI saw you offer a spa day add-on. I could run it for you from my van every week, so you never have to hire a bather.\n\nWant to try it one day next week?",
    emailLine: "I could run your spa day add-on from my grooming van every week, so you never have to hire or train a bather.",
  },
  {
    id: 'lead-twin-peaks-vet',
    name: 'Dr. Owen Hale', business: 'Twin Peaks Pet Hospital', phone: '(415) 555-0159', distanceMi: 3.8,
    why: "Lots of senior patients who can't handle a busy shop.",
    summary: 'Busy animal hospital with five vets and a front desk that gets grooming questions every day.',
    bestTime: 'Weekdays 1 to 2 PM',
    callScript:
      "Hi, this is Sam from Bright Paws Mobile Grooming. Could I speak with whoever handles referrals?\n\nI groom at the curb, which is easier on senior dogs and anxious ones. I'd love to be who your front desk sends people to.\n\nCan I drop off cards and a price sheet?",
    emailLine: "For your senior and anxious patients: grooming at their own curb, no car ride, no busy shop. I'd love to be on your referral list.",
  },
];

// The lead pools "Find me customers" draws from for the other trades. {me} and {biz} become the owner's name
// and business when the leads are handed over.
const TRADE_SEEDS: Record<Exclude<Trade, 'groomer'>, Seed[]> = {
  cleaner: [
    {
      id: 'lead-clean-key-realty',
      name: 'Dana Whitlock', business: 'Keystone Realty', phone: '(415) 555-0161', distanceMi: 1.4,
      why: 'Lists about eight homes a month and every one needs a clean before photos.',
      summary: 'Small brokerage on Valencia with four agents. They stage and shoot every listing, usually on a tight timeline.',
      bestTime: 'Weekday mornings before showings',
      callScript:
        "Hi Dana, this is {me} from {biz}. I'll be quick.\n\nYour listings all need a clean before the photographer comes. I can turn a home around in a day and work around your lockbox.\n\nWould you want me on your list for the next one? First listing clean is 15% off.",
      emailLine: "Every listing needs a clean before photos. I turn homes around in a day, work off your lockbox, and your first listing clean is 15% off.",
    },
    {
      id: 'lead-clean-fern-dental',
      name: 'Dr. Alan Fern', business: 'Fern Street Dental', phone: '(415) 555-0128', distanceMi: 2.2,
      why: 'Their evening cleaning crew just quit, per a post on their page.',
      summary: 'Two-chair dental office in Noe Valley. Open until 6, needs the waiting room and break room done after hours.',
      bestTime: 'Lunch hour, 12 to 1',
      callScript:
        "Hi, this is {me} from {biz}. Could I leave a note for whoever handles the office?\n\nI heard you might be between cleaners. I do small offices after hours, so the place is ready when your first patient walks in.\n\nWould a quick walkthrough this week work?",
      emailLine: "I clean small offices after hours, so the waiting room is spotless before your first patient. Happy to do a free walkthrough this week.",
    },
    {
      id: 'lead-clean-alamo-court',
      name: 'Janelle Price', business: 'Alamo Court Apartments', phone: '(415) 555-0174', distanceMi: 3.1,
      why: 'Forty units and two or three move-outs every month.',
      summary: 'Older building near Alamo Square with an on-site manager who books turnover work herself.',
      bestTime: 'Afternoons, after 2',
      callScript:
        "Hi Janelle, this is {me} with {biz}.\n\nWith forty units you've got move-outs most months. I do turnover cleans fast, so the unit is ready to show the next day.\n\nCould I send you a flat rate per unit?",
      emailLine: "Move-out cleans turned around in a day, at a flat rate per unit, so your next tenant sees a ready apartment.",
    },
    {
      id: 'lead-clean-baker-pm',
      name: 'Marcus Lee', business: 'Baker Property Management', phone: '(415) 555-0153', distanceMi: 4.2,
      why: 'Manages 60 rentals and posts for cleaners twice a year.',
      summary: 'Property manager in the Richmond running single-family rentals. Needs reliable cleans between tenants.',
      bestTime: 'Tuesday or Thursday mornings',
      callScript:
        "Hi Marcus, this is {me} from {biz}.\n\nYou manage a lot of rentals, and finding a cleaner you can count on is half the battle. I show up when I say I will and send photos when I'm done.\n\nWant to try me on your next turnover?",
      emailLine: "I show up on time and send photos when I'm done, so you never have to drive over to check a turnover clean.",
    },
    {
      id: 'lead-clean-ridge-cowork',
      name: 'Sofia Grant', business: 'Ridgeline Cowork', phone: '(415) 555-0189', distanceMi: 0.9,
      why: 'Shared kitchen gets busy, and members keep mentioning it in reviews.',
      summary: 'Coworking space in the Mission with 30 desks, a shared kitchen and two phone booths.',
      bestTime: 'Mid-morning',
      callScript:
        "Hi Sofia, this is {me} from {biz}, just around the corner.\n\nI saw a few reviews mention the kitchen. I could come in twice a week and keep it fresh, plus the bathrooms.\n\nWould you want a quote?",
      emailLine: "Twice a week, I'd keep your kitchen and bathrooms fresh so members notice the space, not the dishes.",
    },
  ],
  landscaper: [
    {
      id: 'lead-yard-stage-co',
      name: 'Nina Ruiz', business: 'Staged Right Home Staging', phone: '(415) 555-0135', distanceMi: 1.8,
      why: 'Stages the inside of homes, but the front yards often let the photos down.',
      summary: 'Two-person staging company working with agents across the south side of the city.',
      bestTime: 'Weekday afternoons',
      callScript:
        "Hi Nina, this is {me} from {biz}.\n\nYou make the inside look perfect. I can do the same for the front yard before photos: mow, edge, trim and fresh mulch in one visit.\n\nWould you want to team up on your next listing?",
      emailLine: "You make the inside look perfect. I'll match it out front: mow, edge, trim and fresh mulch in one visit before photos.",
    },
    {
      id: 'lead-yard-corner-bistro',
      name: 'Leo Carter', business: 'Corner Bistro', phone: '(415) 555-0147', distanceMi: 0.7,
      why: 'Sidewalk planters out front have been dry since summer.',
      summary: 'Neighborhood restaurant in Bernal with a patio, two big planters and a strip of hedge along the sidewalk.',
      bestTime: 'Between 2 and 4, after lunch',
      callScript:
        "Hi Leo, this is {me} from {biz}. I walk past your patio a lot.\n\nI could keep the planters and the hedge looking sharp with a quick visit every two weeks, before you open.\n\nWant me to send a monthly price?",
      emailLine: "A quick visit every two weeks before you open, and your planters and hedge look as good as the food.",
    },
    {
      id: 'lead-yard-cypress-hoa',
      name: 'Grace Liu', business: 'Cypress Commons HOA', phone: '(415) 555-0166', distanceMi: 3.4,
      why: 'Shared lawns and a board that is unhappy with their current crew.',
      summary: 'Townhome community of 24 units with shared lawns, hedges along the drive, and a small courtyard.',
      bestTime: 'Evenings, she is the board president',
      callScript:
        "Hi Grace, this is {me} with {biz}.\n\nI heard the board is looking at landscapers. I'd do the lawns, hedges and courtyard on a set day every week, and send the board a photo after each visit.\n\nCould I walk the property this week?",
      emailLine: "Lawns, hedges and the courtyard on a set day every week, with a photo to the board after each visit.",
    },
    {
      id: 'lead-yard-hill-realty',
      name: 'Owen Hale', business: 'Hillside Realty', phone: '(415) 555-0112', distanceMi: 2.6,
      why: 'Sells a lot of homes with big backyards on the hill.',
      summary: 'Busy agent team in Glen Park. Many listings are older homes with overgrown yards.',
      bestTime: 'Weekday mornings',
      callScript:
        "Hi Owen, this is {me} from {biz}.\n\nCurb appeal sells houses, and a lot of your listings have yards that need a little love. I can do a one-time cleanup before you list.\n\nWould you want me on call for your next one?",
      emailLine: "Curb appeal sells houses. I do one-time yard cleanups before you list, usually in a single morning.",
    },
    {
      id: 'lead-yard-park-flats',
      name: 'Carla Diaz', business: 'Park View Flats', phone: '(415) 555-0198', distanceMi: 4.5,
      why: 'New building with a front lawn nobody has touched since opening.',
      summary: 'Newer 60-unit building with a front lawn, side planters and a manager who books vendor work.',
      bestTime: 'Late morning',
      callScript:
        "Hi Carla, this is {me} from {biz}.\n\nYour front lawn is the first thing residents and visitors see. I'd keep it mowed and edged every week and the planters fresh each season.\n\nCould I send a simple monthly price?",
      emailLine: "Your front lawn is the first thing visitors see. Weekly mow and edge, fresh planters each season, one monthly price.",
    },
  ],
  handyman: [
    {
      id: 'lead-fix-door-realty',
      name: 'Rachel Moss', business: 'Front Door Realty', phone: '(415) 555-0144', distanceMi: 1.1,
      why: 'Inspection reports keep coming back with small fix lists before closing.',
      summary: 'Small brokerage in Noe Valley. Agents scramble for someone to handle repair lists before close.',
      bestTime: 'Weekday mornings',
      callScript:
        "Hi Rachel, this is {me} from {biz}.\n\nWhen an inspection comes back with a fix list, I can knock it out in a day or two so closing stays on track.\n\nWould you want me on your list for the next one?",
      emailLine: "When inspections come back with a fix list, I handle it in a day or two so your closing stays on track.",
    },
    {
      id: 'lead-fix-oak-pm',
      name: 'Victor Hayes', business: 'Oak Street Property Management', phone: '(415) 555-0157', distanceMi: 2.4,
      why: 'Manages 40 rentals and has a long queue of tenant repair requests.',
      summary: 'Property manager in the Haight. Repair requests come in by email and sit for weeks.',
      bestTime: 'Afternoons',
      callScript:
        "Hi Victor, this is {me} with {biz}.\n\nTenant repair requests pile up fast. I could take a batch each week, leaky faucets, sticky doors, loose railings, and send you photos when each one's done.\n\nWant to try me on a few?",
      emailLine: "I could take a batch of tenant repairs each week and send photos when each one is done, so your queue stays short.",
    },
    {
      id: 'lead-fix-ink-cafe',
      name: 'Mei Lin', business: 'Ink and Bean Cafe', phone: '(415) 555-0121', distanceMi: 0.8,
      why: 'Posted about a wobbly counter stool and a door that will not close.',
      summary: 'Cozy cafe in the Mission with a small team. The owner handles repairs herself when she can.',
      bestTime: 'After the lunch rush, around 2',
      callScript:
        "Hi Mei, this is {me} from {biz}, just down the street.\n\nI saw your post about the door and the stools. I could come by before you open and fix both in an hour.\n\nWould tomorrow or the next day work?",
      emailLine: "I can come by before you open and fix the door and those stools in about an hour.",
    },
    {
      id: 'lead-fix-linden-apts',
      name: 'Felix Moreno', business: 'Linden Apartments', phone: '(415) 555-0183', distanceMi: 3.6,
      why: 'Turnover repairs between tenants are backing up.',
      summary: 'Mid-size building in Hayes Valley. The manager needs patching and painting done between tenants.',
      bestTime: 'Late mornings',
      callScript:
        "Hi Felix, this is {me} from {biz}.\n\nBetween tenants there's always patching, painting and a few fixtures to swap. I do all of it, so you only make one call.\n\nCould I give you a flat price per unit?",
      emailLine: "Patching, painting and fixture swaps between tenants, from one person at a flat price per unit.",
    },
    {
      id: 'lead-fix-pine-studio',
      name: 'Theo Grant', business: 'Pine Yoga Studio', phone: '(415) 555-0196', distanceMi: 4.4,
      why: 'Wants mirrors and shelves mounted before a reopening next month.',
      summary: 'Yoga studio in the Sunset reopening after a remodel. Needs mirrors, shelves and hooks put up.',
      bestTime: 'Between classes, around noon',
      callScript:
        "Hi Theo, this is {me} from {biz}.\n\nI heard you're reopening soon. I can mount the mirrors, shelves and hooks in a day so you're ready for your first class.\n\nWant me to come measure this week?",
      emailLine: "Mirrors, shelves and hooks mounted in a day, so the studio is ready for your first class back.",
    },
  ],
};

/** The same leads in Spanish, by id. Names, businesses and numbers stay; the words change. */
const SEEDS_ES: Record<string, Pick<Seed, 'why' | 'summary' | 'bestTime' | 'callScript' | 'emailLine'>> = {
  'lead-bernal-pack': {
    why: 'Pasea 30 perros a la semana y no tiene un groomer a quien recomendar.',
    summary: 'Equipo de dos paseadoras en Bernal Hill. Paseos en grupo en la mañana, individuales después de las 2. Sus clientes son parejas ocupadas que nunca tienen tiempo de ir a un groomer.',
    bestTime: 'Después de la 1 PM, entre paseos',
    callScript:
      'Hola Rosa, soy Sam de Bright Paws, el groomer móvil. Me pediste que te llamara otra vez esta tarde.\n\nTus clientes ya te confían a sus perros. Seguro muchos necesitan baño y uñas, y yo llego a la puerta en una van, así nadie pierde su sábado.\n\n¿Te animarías a repartir unas tarjetas? Quien venga de tu parte tiene $10 de descuento, y yo te doy $10 por cada reserva como agradecimiento.\n\nSi dice que tal vez: "Sin presión. ¿Te puedo dejar unas tarjetas el jueves?"',
    emailLine: 'Tus paseadoras ya saben qué perros necesitan baño. Me encantaría ser el groomer que recomiendas: llego a la puerta y tus clientes tienen $10 de descuento.',
  },
  'lead-wag-loft': {
    why: 'Cuarenta perros al día, sin servicio de baño, y los dueños lo piden cada semana.',
    summary: 'Guardería canina techada en la Mission, abierta de 7 a 7. Mucho movimiento en la mañana, tranquilo al mediodía. No hay grooming en el lugar.',
    bestTime: '11 AM a 1 PM, después de la entrada',
    callScript:
      'Hola Marcus, soy Sam de Bright Paws Mobile Grooming. Seré breve, sé que las mañanas son una locura.\n\nTrabajo desde una van, así que podría estacionarme afuera del Loft un día a la semana y bañar a los perros mientras ya están contigo. Los dueños recogen un perro limpio y tú no mueves un dedo.\n\n¿Probamos un miércoles a ver cómo va?\n\nSi pregunta por espacio: "Solo necesito un lugar para estacionar. Todo lo demás está en la van."',
    emailLine: '¿Y si los perros de tu guardería se fueran limpios a casa una vez por semana? Me estaciono afuera con mi van, baño en las horas tranquilas y los dueños me pagan directo.',
  },
  'lead-quarry-vet': {
    why: 'Manda a casa a los perros operados con una nota de "nada de peluquería por dos semanas".',
    summary: 'Clínica veterinaria pequeña en Glen Park con tres veterinarios. Dan una hoja de recomendaciones, pero ningún groomer en ella va a domicilio.',
    bestTime: 'Entre semana de 2 a 3 PM, entre citas',
    callScript:
      'Hola, soy Sam de Bright Paws Mobile Grooming. ¿Le puedo dejar un mensaje rápido a la Dra. Nair, o a quien lleve su lista de recomendaciones?\n\nSoy groomer móvil, así que voy a la casa. Eso ayuda a los perros mayores y a los que vienen de una cirugía y no deberían estar en una peluquería llena.\n\nMe encantaría estar en la lista que reparten. ¿Puedo pasar a dejar tarjetas esta semana?\n\nSi preguntan por el trato: "Soy muy cuidadoso con los mayores, y siempre reviso con el dueño cualquier indicación del veterinario."',
    emailLine: 'Para sus pacientes mayores y recién operados: los baño frente a su casa en una van tranquila, sin viaje en carro ni peluquería llena. Me encantaría estar en su hoja de recomendaciones.',
  },
  'lead-dolores-flats': {
    why: '120 departamentos que aceptan mascotas, y anuncian "beneficios para residentes" en su sitio.',
    summary: 'Edificio mediano cerca del parque con área para perros en la azotea. La administradora organiza un evento para residentes cada mes.',
    bestTime: 'Martes o jueves en la mañana',
    callScript:
      'Hola Janelle, soy Sam de Bright Paws, groomer móvil aquí en la ciudad.\n\nVi que Dolores Flats acepta mascotas. Me encantaría ofrecerles a tus residentes un día de grooming: me estaciono enfrente una vez al mes, los residentes reservan su horario y nadie tiene que salir del edificio.\n\nAl edificio no le cuesta nada. ¿Organizamos uno para enero?\n\nSi pregunta por el estacionamiento: "Necesito un lugar por unas seis horas. La van es silenciosa y tiene todo adentro."',
    emailLine: 'Un beneficio para residentes que no te cuesta nada: un día de grooming al mes enfrente del edificio. Reservan su horario y sus perros vuelven limpios sin salir.',
  },
  'lead-good-sit': {
    why: 'Entrena cachorros nerviosos cuyos dueños temen su primer baño en peluquería.',
    summary: 'Negocio de un solo entrenador con clases para cachorros en el Inner Richmond, más visitas a domicilio. Muchos dueños primerizos y nerviosos.',
    bestTime: 'En la noche, después de las 6 PM',
    callScript:
      'Hola Tom, soy Sam de Bright Paws Mobile Grooming.\n\nTrabajas con muchos cachorros nerviosos, ¿verdad? Un primer baño en una peluquería ruidosa puede deshacer semanas de entrenamiento. Yo atiendo un perro a la vez en una van tranquila, frente a su casa.\n\n¿Te gustaría recomendarme con los dueños de tus cachorros? Les haría el primer baño con descuento.\n\nSi le interesa: "Hasta podría hacer una presentación de la van después de una de tus clases."',
    emailLine: 'Una peluquería ruidosa puede deshacer semanas de entrenamiento. Yo baño un perro a la vez en una van tranquila frente a la casa, y tus clientes tienen descuento en su primer baño.',
  },
  'lead-noe-strollers': {
    why: 'Pasea a los mismos 20 perros cada día, justo en tu ruta del jueves.',
    summary: 'Paseadora independiente en Noe Valley con lista de espera. Sube fotos de su manada todos los días y sus clientes le son muy fieles.',
    bestTime: 'Mediodía a 1 PM',
    callScript:
      'Hola Ellie, soy Sam de Bright Paws. Trabajo desde una van y estoy en Noe Valley cada jueves.\n\nSe nota que tus clientes te quieren mucho. Si alguno necesita groomer, podría atender a sus perros justo después de tu paseo, así llegan a casa cansados y limpios.\n\n¿Quieres probar con uno o dos?',
    emailLine: 'Estoy en Noe Valley cada jueves con mi van de grooming. Podría bañar a tus perros justo después de tu ruta, así llegan a casa cansados y limpios.',
  },
  'lead-sunny-den': {
    why: 'Se quedaron sin bañador y están rechazando pedidos de baño.',
    summary: 'Guardería y hospedaje en Dogpatch. Los perros hospedados casi siempre necesitan un baño antes de volver a casa después de una semana.',
    bestTime: '1 a 3 PM',
    callScript:
      'Hola Andre, soy Sam de Bright Paws Mobile Grooming.\n\nMe enteré de que tal vez estás sin bañador. Tus perros hospedados seguro necesitan un baño antes de irse, y yo podría pasar con mi van y encargarme.\n\n¿Puedo pasar esta semana a mostrarte cómo trabajo?',
    emailLine: 'Los perros que vuelven a casa después de una semana hospedados casi siempre necesitan baño. Podría pasar con mi van y quitarte eso de encima.',
  },
  'lead-kibble-kettle': {
    why: 'Vende champú y cepillos, pero manda a otro lado las preguntas de grooming.',
    summary: 'Tienda de mascotas del barrio en Cole Valley con un tablero comunitario junto a la caja y un rincón de adopción los fines de semana.',
    bestTime: 'Entre semana, de 10 a 11 AM',
    callScript:
      'Hola Grace, soy Sam de Bright Paws Mobile Grooming.\n\nCuando te preguntan por grooming, ¿te gustaría tener un groomer móvil a quien recomendar? Dejaría tarjetas junto a la caja, y yo mando a mis clientes contigo para comida y accesorios.\n\n¿Paso el sábado con unas tarjetas?',
    emailLine: 'Cuando tus clientes pregunten por grooming, me encantaría ser a quien recomiendas. Yo también mando a mis clientes contigo para comida y accesorios.',
  },
  'lead-lucky-leash': {
    why: 'Tres paseadores cubren el Outer Sunset, donde no trabaja ningún groomer móvil.',
    summary: 'Pequeña empresa de paseos cerca de Ocean Beach. Muchos perros grandes de playa que vuelven llenos de arena.',
    bestTime: 'Después de las 3 PM',
    callScript:
      'Hola Ben, soy Sam de Bright Paws Mobile Grooming.\n\nSeguro muchos de tus perros de playa llegan a casa llenos de arena. Yo trabajo desde una van, así que puedo enjuagarlos y cepillarlos ahí mismo en la casa.\n\n¿Les interesaría a tus clientes? Les daría $10 de descuento en el primero.',
    emailLine: 'Seguro tus perros de playa llegan con arena. Puedo enjuagarlos y cepillarlos frente a la casa, y tus clientes tienen $10 de descuento en la primera visita.',
  },
  'lead-hayes-commons': {
    why: 'Edificio nuevo de 200 departamentos con un cuarto de baño para perros que nadie usa.',
    summary: 'Edificio reciente en Hayes Valley con un spa para mascotas y un conserje que reserva servicios para residentes.',
    bestTime: 'Lunes, a media mañana',
    callScript:
      'Hola Victor, soy Sam de Bright Paws Mobile Grooming.\n\nVi que Hayes Commons tiene un spa para mascotas. La mayoría de los residentes no tiene tiempo de usarlo. Podría hacer un día de grooming ahí o enfrente, y tu conserje reserva los horarios.\n\n¿Te animas a un día de prueba el mes que viene?',
    emailLine: 'Tu spa para mascotas podría ser un beneficio de verdad: haría un día de grooming ahí una vez al mes, y tu conserje reserva los horarios de los residentes.',
  },
  'lead-crumb-paw': {
    why: 'Terraza pet friendly llena de clientes fijos cada fin de semana en la mañana.',
    summary: 'Café pequeño en la Mission con terraza para perros y un frasco de premios. Organiza una "yappy hour" el primer domingo de cada mes.',
    bestTime: 'Entre semana de 2 a 4 PM, después del almuerzo',
    callScript:
      'Hola Nina, soy Sam de Bright Paws Mobile Grooming. He tomado café en tu terraza con mi propio perro.\n\n¿Te animarías a que estacione la van en una de tus yappy hours? Les cortaría las uñas a tus clientes fijos mientras toman su café.\n\nAtrae gente y hace que se queden un ratito más.',
    emailLine: '¿Cortes de uñas rápidos en tu próxima yappy hour? Estaciono la van afuera, tus clientes se quedan por otro café y no te cuesta nada.',
  },
  'lead-pacific-pups': {
    why: 'Sus clientes pagan bien y esperan todo en la puerta de su casa.',
    summary: 'Servicio de paseos de alto nivel en Pacific Heights. Muchos clientes tienen doodles que necesitan grooming cada seis semanas.',
    bestTime: 'Media mañana, de 10 a 12',
    callScript:
      'Hola Leah, soy Sam de Bright Paws Mobile Grooming.\n\nCreo que a tus clientes les encantaría el grooming en su puerta. Doodles cada seis semanas, sin manejar, sin sala de espera.\n\n¿Te gustaría ofrecérselo? Te agradecería cada reserva.',
    emailLine: 'Tus clientes ya tienen paseos de puerta a puerta. El grooming de puerta a puerta encaja perfecto, y los doodles cada seis semanas son mi especialidad.',
  },
  'lead-mission-bay-lofts': {
    why: 'El boletín para residentes llega a 300 departamentos, la mitad con mascotas.',
    summary: 'Edificio grande de lofts en Mission Bay. La administradora manda un boletín cada mes y le encanta destacar negocios locales.',
    bestTime: 'Miércoles en la tarde',
    callScript:
      'Hola Carla, soy Sam de Bright Paws Mobile Grooming.\n\nMe encantaría un espacio en tu boletín para residentes. Les daría $15 de descuento a los residentes de Mission Bay Lofts, y hago el grooming justo afuera del edificio.\n\n¿Te puedo mandar un texto corto y una foto?',
    emailLine: 'Un negocio local para tu boletín: $15 de descuento en grooming para residentes, justo afuera del edificio.',
  },
  'lead-tail-end': {
    why: 'Anuncia un extra de día de spa pero no logra tener personal para hacerlo.',
    summary: 'Guardería en SoMa con lista de espera larga. Venden un extra de día de spa pero les cuesta mantener un bañador.',
    bestTime: '11 AM a 1 PM',
    callScript:
      'Hola Sofia, soy Sam de Bright Paws Mobile Grooming.\n\nVi que ofrecen un día de spa como extra. Podría hacerlo yo desde mi van cada semana, así nunca tienen que contratar a un bañador.\n\n¿Quieres probar un día la semana que viene?',
    emailLine: 'Podría hacer su día de spa desde mi van de grooming cada semana, así nunca tienen que contratar ni entrenar a un bañador.',
  },
  'lead-twin-peaks-vet': {
    why: 'Muchos pacientes mayores que no aguantan una peluquería llena.',
    summary: 'Hospital veterinario con mucho movimiento, cinco veterinarios y una recepción que recibe preguntas de grooming todos los días.',
    bestTime: 'Entre semana de 1 a 2 PM',
    callScript:
      'Hola, soy Sam de Bright Paws Mobile Grooming. ¿Podría hablar con quien se encarga de las recomendaciones?\n\nYo hago el grooming frente a la casa, que es más fácil para perros mayores y nerviosos. Me encantaría ser a quien su recepción recomienda.\n\n¿Puedo pasar a dejar tarjetas y una lista de precios?',
    emailLine: 'Para sus pacientes mayores y nerviosos: grooming frente a su propia casa, sin viaje en carro ni peluquería llena. Me encantaría estar en su lista de recomendaciones.',
  },
  'lead-clean-key-realty': {
    why: 'Publica unas ocho casas al mes y todas necesitan limpieza antes de las fotos.',
    summary: 'Inmobiliaria pequeña en Valencia con cuatro agentes. Preparan y fotografían cada casa, casi siempre con poco tiempo.',
    bestTime: 'Entre semana en la mañana, antes de las visitas',
    callScript:
      'Hola Dana, soy {me} de {biz}. Seré breve.\n\nTodas tus casas necesitan limpieza antes de que llegue el fotógrafo. Puedo dejar una casa lista en un día y trabajar con tu caja de llaves.\n\n¿Me pones en tu lista para la próxima? La primera limpieza tiene 15% de descuento.',
    emailLine: 'Cada casa en venta necesita limpieza antes de las fotos. La dejo lista en un día, trabajo con tu caja de llaves y la primera limpieza tiene 15% de descuento.',
  },
  'lead-clean-fern-dental': {
    why: 'Su equipo de limpieza de la noche acaba de renunciar, según una publicación en su página.',
    summary: 'Consultorio dental de dos sillones en Noe Valley. Abierto hasta las 6, necesita limpiar la sala de espera y la cocina después de cerrar.',
    bestTime: 'Hora del almuerzo, de 12 a 1',
    callScript:
      'Hola, soy {me} de {biz}. ¿Le puedo dejar un mensaje a quien se encarga del consultorio?\n\nMe enteré de que tal vez están sin limpieza. Yo limpio oficinas pequeñas después de cerrar, así todo está listo cuando llega el primer paciente.\n\n¿Les funciona una visita rápida esta semana?',
    emailLine: 'Limpio oficinas pequeñas después de cerrar, así la sala de espera está impecable antes del primer paciente. Con gusto paso a verla gratis esta semana.',
  },
  'lead-clean-alamo-court': {
    why: 'Cuarenta departamentos y dos o tres mudanzas cada mes.',
    summary: 'Edificio antiguo cerca de Alamo Square con una administradora en el lugar que contrata ella misma la limpieza entre inquilinos.',
    bestTime: 'En la tarde, después de las 2',
    callScript:
      'Hola Janelle, soy {me} de {biz}.\n\nCon cuarenta departamentos tienes mudanzas casi cada mes. Hago limpiezas de salida rápido, así el departamento está listo para mostrar al día siguiente.\n\n¿Te mando una tarifa fija por departamento?',
    emailLine: 'Limpiezas de salida listas en un día, con tarifa fija por departamento, para que tu próximo inquilino vea un lugar listo.',
  },
  'lead-clean-baker-pm': {
    why: 'Administra 60 rentas y busca limpieza dos veces al año.',
    summary: 'Administrador de propiedades en el Richmond con casas de renta. Necesita limpiezas confiables entre inquilinos.',
    bestTime: 'Martes o jueves en la mañana',
    callScript:
      'Hola Marcus, soy {me} de {biz}.\n\nAdministras muchas rentas, y encontrar a alguien de confianza para limpiar es la mitad del trabajo. Llego cuando digo que llego y mando fotos al terminar.\n\n¿Me pruebas en tu próximo cambio de inquilino?',
    emailLine: 'Llego a tiempo y mando fotos al terminar, así nunca tienes que ir a revisar una limpieza entre inquilinos.',
  },
  'lead-clean-ridge-cowork': {
    why: 'La cocina compartida se llena, y los miembros lo mencionan en sus reseñas.',
    summary: 'Coworking en la Mission con 30 escritorios, una cocina compartida y dos cabinas telefónicas.',
    bestTime: 'Media mañana',
    callScript:
      'Hola Sofia, soy {me} de {biz}, aquí a la vuelta.\n\nVi que unas reseñas mencionan la cocina. Podría venir dos veces por semana a mantenerla limpia, y también los baños.\n\n¿Quieres una cotización?',
    emailLine: 'Dos veces por semana mantendría limpios tu cocina y tus baños, para que los miembros noten el espacio y no los platos.',
  },
  'lead-yard-stage-co': {
    why: 'Prepara el interior de las casas, pero los jardines de enfrente arruinan las fotos.',
    summary: 'Empresa de dos personas que prepara casas para la venta con agentes en todo el sur de la ciudad.',
    bestTime: 'Entre semana en la tarde',
    callScript:
      'Hola Nina, soy {me} de {biz}.\n\nTú dejas el interior perfecto. Yo puedo hacer lo mismo con el jardín de enfrente antes de las fotos: cortar, bordes, poda y mantillo nuevo en una sola visita.\n\n¿Te gustaría que trabajemos juntos en tu próxima casa?',
    emailLine: 'Tú dejas el interior perfecto. Yo lo igualo afuera: corte, bordes, poda y mantillo nuevo en una visita antes de las fotos.',
  },
  'lead-yard-corner-bistro': {
    why: 'Las jardineras de la banqueta están secas desde el verano.',
    summary: 'Restaurante de barrio en Bernal con terraza, dos jardineras grandes y un seto a lo largo de la banqueta.',
    bestTime: 'Entre 2 y 4, después del almuerzo',
    callScript:
      'Hola Leo, soy {me} de {biz}. Paso mucho por tu terraza.\n\nPodría mantener las jardineras y el seto impecables con una visita rápida cada dos semanas, antes de que abras.\n\n¿Te mando un precio mensual?',
    emailLine: 'Una visita rápida cada dos semanas antes de abrir, y tus jardineras y tu seto se ven tan bien como la comida.',
  },
  'lead-yard-cypress-hoa': {
    why: 'Jardines compartidos y una mesa directiva descontenta con su equipo actual.',
    summary: 'Comunidad de 24 casas con jardines compartidos, setos a lo largo de la entrada y un patio pequeño.',
    bestTime: 'En la noche, ella preside la mesa directiva',
    callScript:
      'Hola Grace, soy {me} de {biz}.\n\nMe enteré de que la mesa directiva está buscando jardinero. Haría el pasto, los setos y el patio el mismo día cada semana, y le mandaría una foto a la mesa después de cada visita.\n\n¿Puedo recorrer la propiedad esta semana?',
    emailLine: 'Pasto, setos y patio el mismo día cada semana, con una foto para la mesa directiva después de cada visita.',
  },
  'lead-yard-hill-realty': {
    why: 'Vende muchas casas con patios grandes en la colina.',
    summary: 'Equipo de agentes con mucho trabajo en Glen Park. Muchas casas son antiguas con jardines descuidados.',
    bestTime: 'Entre semana en la mañana',
    callScript:
      'Hola Owen, soy {me} de {biz}.\n\nUna buena fachada vende casas, y muchas de las tuyas tienen jardines que necesitan cariño. Puedo hacer una limpieza única antes de que las publiques.\n\n¿Te gustaría tenerme a la mano para la próxima?',
    emailLine: 'Una buena fachada vende casas. Hago limpiezas de jardín únicas antes de publicar, casi siempre en una mañana.',
  },
  'lead-yard-park-flats': {
    why: 'Edificio nuevo con un jardín al frente que nadie ha tocado desde que abrió.',
    summary: 'Edificio reciente de 60 departamentos con jardín al frente, jardineras a los lados y un administrador que contrata proveedores.',
    bestTime: 'Media mañana',
    callScript:
      'Hola Carla, soy {me} de {biz}.\n\nTu jardín de enfrente es lo primero que ven los residentes y las visitas. Lo mantendría cortado y con bordes cada semana, y las jardineras frescas cada temporada.\n\n¿Te mando un precio mensual sencillo?',
    emailLine: 'Tu jardín de enfrente es lo primero que ven las visitas. Corte y bordes cada semana, jardineras frescas cada temporada, un solo precio mensual.',
  },
  'lead-fix-door-realty': {
    why: 'Las inspecciones siempre salen con listas de arreglos pequeños antes del cierre.',
    summary: 'Inmobiliaria pequeña en Noe Valley. Los agentes batallan para encontrar quién haga los arreglos antes del cierre.',
    bestTime: 'Entre semana en la mañana',
    callScript:
      'Hola Rachel, soy {me} de {biz}.\n\nCuando una inspección sale con lista de arreglos, puedo resolverla en uno o dos días para que el cierre siga a tiempo.\n\n¿Me pones en tu lista para la próxima?',
    emailLine: 'Cuando las inspecciones salen con lista de arreglos, la resuelvo en uno o dos días para que tu cierre siga a tiempo.',
  },
  'lead-fix-oak-pm': {
    why: 'Administra 40 rentas y tiene una fila larga de reparaciones pendientes.',
    summary: 'Administrador de propiedades en el Haight. Los pedidos de reparación llegan por correo y se quedan semanas sin atender.',
    bestTime: 'En la tarde',
    callScript:
      'Hola Victor, soy {me} de {biz}.\n\nLos pedidos de reparación de los inquilinos se acumulan rápido. Podría tomar un grupo cada semana, llaves que gotean, puertas que se atoran, barandales flojos, y mandarte fotos cuando termine cada uno.\n\n¿Me pruebas con algunos?',
    emailLine: 'Podría tomar un grupo de reparaciones cada semana y mandarte fotos al terminar cada una, para que tu lista se mantenga corta.',
  },
  'lead-fix-ink-cafe': {
    why: 'Publicó sobre un banco que se tambalea y una puerta que no cierra.',
    summary: 'Café acogedor en la Mission con un equipo pequeño. La dueña hace los arreglos ella misma cuando puede.',
    bestTime: 'Después de la hora del almuerzo, como a las 2',
    callScript:
      'Hola Mei, soy {me} de {biz}, aquí en la misma calle.\n\nVi tu publicación sobre la puerta y los bancos. Podría pasar antes de que abras y arreglar las dos cosas en una hora.\n\n¿Te funciona mañana o pasado?',
    emailLine: 'Puedo pasar antes de que abras y arreglar la puerta y esos bancos en más o menos una hora.',
  },
  'lead-fix-linden-apts': {
    why: 'Los arreglos entre inquilinos se están acumulando.',
    summary: 'Edificio mediano en Hayes Valley. El administrador necesita resanar y pintar entre inquilinos.',
    bestTime: 'Media mañana',
    callScript:
      'Hola Felix, soy {me} de {biz}.\n\nEntre inquilinos siempre hay que resanar, pintar y cambiar algunas piezas. Yo hago todo, así solo haces una llamada.\n\n¿Te doy un precio fijo por departamento?',
    emailLine: 'Resanar, pintar y cambiar piezas entre inquilinos, con una sola persona y precio fijo por departamento.',
  },
  'lead-fix-pine-studio': {
    why: 'Quiere espejos y repisas instalados antes de reabrir el mes que viene.',
    summary: 'Estudio de yoga en el Sunset que reabre después de una remodelación. Necesita colgar espejos, repisas y ganchos.',
    bestTime: 'Entre clases, como al mediodía',
    callScript:
      'Hola Theo, soy {me} de {biz}.\n\nMe enteré de que reabren pronto. Puedo instalar los espejos, las repisas y los ganchos en un día para que estén listos para su primera clase.\n\n¿Paso a medir esta semana?',
    emailLine: 'Espejos, repisas y ganchos instalados en un día, para que el estudio esté listo para la primera clase.',
  },
};

/** A seed in the current language. */
const localized = (seed: Seed): Seed => (getLang() === 'es' ? { ...seed, ...SEEDS_ES[seed.id] } : seed);

/** Leads "Find me customers" can hand over for this owner's trade, not yet in their list. */
export function sampleLeads(trade: Trade, user: PortalUser | null): Lead[] {
  const me = user?.firstName || tr('me', 'yo');
  const biz = user?.business || tr('my business', 'mi negocio');
  if (trade === 'groomer') {
    // The groomer scripts are written as the demo owner; another groomer signs them with their own name.
    const sign = (text: string) => text
      .replaceAll('Sam from Bright Paws Mobile Grooming', `${me} from ${biz}`).replaceAll('Sam with Bright Paws Mobile Grooming', `${me} with ${biz}`).replaceAll('Sam from Bright Paws', `${me} from ${biz}`)
      .replaceAll('Sam de Bright Paws Mobile Grooming', `${me} de ${biz}`).replaceAll('Sam de Bright Paws', `${me} de ${biz}`);
    return SEEDS.map(localized).map((seed) => ({ ...seed, callScript: sign(seed.callScript), emailLine: sign(seed.emailLine), status: 'new', releasedAt: '' }));
  }
  const fill = (text: string) => text.replaceAll('{me}', me).replaceAll('{biz}', biz);
  return TRADE_SEEDS[trade].map(localized).map((seed) => ({ ...seed, callScript: fill(seed.callScript), emailLine: fill(seed.emailLine), status: 'new', releasedAt: '' }));
}

export const demoLeads = (): Lead[] => SEEDS.map(localized).map((seed, i) => {
  const lead: Lead = { ...seed, status: 'new', releasedAt: morning(Math.floor(i / LEAD_CAPS.jack.perMorning)) };
  // Rosa didn't pick up this morning and the voicemail said "try after 1", so the demo opens with a call-back due today.
  if (seed.id === 'lead-bernal-pack') {
    return { ...lead, status: 'voicemail', statusAt: new Date(Date.now() - 90 * 60_000).toISOString(), callBackOn: new Date().toISOString(), note: tr('Her voicemail says try after 1, between walks', 'Su buzón dice que llames después de la 1, entre paseos') };
  }
  return lead;
});
