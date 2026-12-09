// The captions Jack "writes" for a photo, one per tone. Real captioning comes with the backend; the demo picks from these.
import type { Post, Trade } from '@/lib/portal/types';
import type { DemoPhotoKey } from './DemoPhotos';

export type Tone = 'warm' | 'playful' | 'short';
export const TONES: { id: Tone; label: string }[] = [
  { id: 'warm', label: 'Warm' },
  { id: 'playful', label: 'Playful' },
  { id: 'short', label: 'Short' },
];

export type Channel = Post['channel'];
export const CHANNELS: { id: Channel; label: string }[] = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'google-business', label: 'Google' },
];

type Captions = Record<Tone, string>;

const BY_PHOTO: Record<DemoPhotoKey, Captions> = {
  'demo:dog': {
    warm: 'Olive came out of the van soft as a cloud and twice as proud. Thank you for trusting me with your girl. Booking this week in Noe Valley.',
    playful: 'Breaking news: local pup achieves maximum fluff. Olive would like everyone to know she is a cloud now. Your turn?',
    short: 'Fresh groom, maximum fluff. Booking this week.',
  },
  'demo:van': {
    warm: 'This is where the magic happens, right at your curb. Quiet, clean, and no car rides for your pup. Booking across the city all week.',
    playful: 'The fluff mobile is rolling. If you see it, wave. If your dog sees it, expect zoomies. Booking now.',
    short: 'Your driveway, our spa. Booking all week.',
  },
  'demo:split': {
    warm: 'Same sweet dog, one calm afternoon. Biscuit was patient through every tangle and left lighter in more ways than one.',
    playful: 'Before: tumbleweed. After: runway ready. Biscuit has entered his main character era.',
    short: 'Before and after. One calm afternoon.',
  },
  'demo:spa': {
    warm: 'Spa day for the weekend crew. Warm bath, blueberry facial, nails done, and zero car rides. A few spots left.',
    playful: 'Bubbles, a towel turban, and absolutely no drama. Weekend spa days are open, bring your bath-hater.',
    short: 'Weekend spa day. A few spots left.',
  },
  'demo:kitchen': {
    warm: 'Counters cleared, cabinets wiped, every corner done. There’s nothing like walking into a kitchen that just got a deep clean. I have two openings this week.',
    playful: 'This kitchen is so clean it’s practically asking you to cook. (Or order takeout and admire it.) Booking now.',
    short: 'Deep clean, done right. Openings this week.',
  },
  'demo:cleaner-van': {
    warm: 'Loaded up and on the way. I bring all my own supplies, so you don’t have to buy a thing. Booking across the city all week.',
    playful: 'If you see this van, someone’s about to come home very happy. Booking now.',
    short: 'All supplies included. Booking all week.',
  },
  'demo:counter-split': {
    warm: 'Same counter, one careful afternoon. Every crumb, ring and smudge gone. Move-outs and deep cleans are open this month.',
    playful: 'Before: crime scene. After: showroom. Your counters could be next.',
    short: 'Before and after. One afternoon.',
  },
  'demo:caddy': {
    warm: 'Packed and ready for tomorrow’s homes. Same gentle products every visit, safe for kids and pets. A few openings left.',
    playful: 'My caddy is packed and ready to fight your grime. A few spots left this week.',
    short: 'Packed and ready. A few spots left.',
  },
  'demo:lawn': {
    warm: 'Fresh stripes and clean edges to start the weekend. Weekly and every-other-week mowing is open in your neighborhood.',
    playful: 'These stripes are straighter than my handwriting. Want yours next? Booking now.',
    short: 'Fresh mow, clean edges. Booking now.',
  },
  'demo:landscaper-van': {
    warm: 'Truck’s loaded and rolling through Noe Valley and Bernal this week. Mowing, hedges, cleanups. Reply to get on the route.',
    playful: 'If you hear a mower, it’s probably me. Wave! Booking this week.',
    short: 'On your street this week. Booking now.',
  },
  'demo:hedge-split': {
    warm: 'This hedge hadn’t seen shears in a year. One morning later, it’s back in shape. Spring cleanups are booking now.',
    playful: 'Before: shrub monster. After: tidy little box. I love this job.',
    short: 'Before and after. One morning.',
  },
  'demo:flowers': {
    warm: 'Fresh mulch and a new flower bed out front. Small changes make a big first impression. Planting spots open this month.',
    playful: 'Brought the color. Neighbors have been slowing down to look. Want a bed like this?',
    short: 'New flower bed. Planting spots open.',
  },
  'demo:shelves': {
    warm: 'TV mounted, cords hidden, shelves level. A clean wall makes the whole room feel finished. Openings this week.',
    playful: 'Level? Checked. Cords? Gone. Living room? Upgraded. Who’s next?',
    short: 'TV and shelves up. Openings this week.',
  },
  'demo:handyman-van': {
    warm: 'Tools loaded and ready for your fix-it list. Small jobs welcome, I’m happy to knock out a few in one visit.',
    playful: 'This van runs on coffee and fix-it lists. Send me yours.',
    short: 'Small jobs welcome. Booking this week.',
  },
  'demo:wall-split': {
    warm: 'A hole like this is easy to stop seeing. Patched, sanded and painted in an afternoon, and now you’d never know.',
    playful: 'Before: doorknob vs. wall. After: wall wins. Drywall patches booking now.',
    short: 'Patched and painted. One afternoon.',
  },
  'demo:toolbox': {
    warm: 'Packed up for tomorrow. Doors, faucets, shelves, whatever’s on your list. A few openings left this week.',
    playful: 'Toolbox: ready. Fix-it list: bring it on. A few openings left.',
    short: 'Ready for your list. Openings this week.',
  },
};

const OWN_PHOTO: Record<Trade, Captions> = {
  groomer: {
    warm: 'Another happy pup, groomed right at home. Thank you for letting me be part of their routine. I have a few openings this week.',
    playful: 'Freshly groomed and fully aware of it. Who’s next? A few openings this week.',
    short: 'Fresh groom, right at your curb. Openings this week.',
  },
  cleaner: {
    warm: 'Another home sparkling and ready for the weekend. Thank you for trusting me with your space. I have a few openings this week.',
    playful: 'Clean enough to eat off. (Please use a plate.) A few openings this week.',
    short: 'Fresh clean, done right. Openings this week.',
  },
  landscaper: {
    warm: 'Another yard looking its best. Thank you for letting me take care of it. I have a few openings on the route this week.',
    playful: 'This yard just got a glow-up. Yours could be next. A few openings this week.',
    short: 'Yard done right. Openings this week.',
  },
  handyman: {
    warm: 'Another fix-it list checked off. Thank you for trusting me in your home. I have a few openings this week.',
    playful: 'One more thing fixed, one less thing bugging you. Who’s next?',
    short: 'Fixed and done. Openings this week.',
  },
};

export function captionFor(photo: string | undefined, tone: Tone, trade: Trade): string {
  const set = photo && photo in BY_PHOTO ? BY_PHOTO[photo as DemoPhotoKey] : OWN_PHOTO[trade];
  return set[tone];
}
