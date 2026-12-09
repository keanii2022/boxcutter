// Demo data for the reviews tool. Invented people for the invented demo business; public repo, nothing real.
import type { Review, ReviewAsk } from '../types';

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

export const DEMO_REVIEWS: Review[] = [
  {
    id: 'rv1', author: 'Ana R.', stars: 5, source: 'google-business', at: daysAgo(2),
    text: 'Showed up right on time, the van was spotless, and Olive came back fluffy and calm. Booking again next month.',
    reply: { status: 'waiting', body: 'Thank you, Ana! Olive was a total sweetheart the whole time. See you both next month.' },
  },
  {
    id: 'rv2', author: 'Jules M.', stars: 3, source: 'google-business', at: daysAgo(6),
    text: 'My dog looked great, but the groomer showed up almost an hour late and I had to move a meeting. A heads-up text would have helped.',
    reply: {
      status: 'waiting',
      body: 'Jules, you’re right, and I’m sorry. An hour late with no heads-up isn’t okay when you’ve planned your day around us. I now text every client the moment I’m running behind. Thank you for telling me, and I’d like the chance to make it right.',
    },
  },
  {
    id: 'rv3', author: 'Kofi A.', stars: 5, source: 'yelp', at: daysAgo(11),
    text: 'Our senior lab hates the salon. Grooming in the driveway was a game changer. Gentle, patient, and a fair price.',
    reply: { status: 'waiting', body: 'Kofi, that means a lot. Senior pups deserve a slow, quiet groom, and Ruby did so well. Thanks for having me out.' },
  },
  {
    id: 'rv4', author: 'Dev P.', stars: 5, source: 'google-business', at: daysAgo(27),
    text: 'Pepper’s schnauzer cut is always perfect. Easy to book, easy to pay.',
    reply: { status: 'sent', body: 'Thanks, Dev! Pepper is one of my favorite regulars.' },
  },
  {
    id: 'rv5', author: 'Marisol T.', stars: 5, source: 'facebook', at: daysAgo(39),
    text: 'Two dogs, one visit, zero stress. Even the nail trim went without the usual drama.',
    reply: { status: 'sent', body: 'Thank you, Marisol! Both of them were champs.' },
  },
  {
    id: 'rv6', author: 'Ellie W.', stars: 4, source: 'yelp', at: daysAgo(52),
    text: 'Great groom and super friendly. Took a little longer than quoted, but worth it.',
    reply: { status: 'sent', body: 'Thanks, Ellie! I took my time on the matting, and I’ll give you a better time estimate next visit.' },
  },
  {
    id: 'rv7', author: 'Nate G.', stars: 5, source: 'google-business', at: daysAgo(68),
    text: 'Every six weeks like clockwork. Our doodle actually gets excited when the van pulls up.',
    reply: { status: 'sent', body: 'Nate, that van-pull-up excitement is the best part of my day. Thank you!' },
  },
  {
    id: 'rv8', author: 'Iris H.', stars: 5, source: 'facebook', at: daysAgo(84),
    text: 'First time using a mobile groomer and I’m not going back. Kind, careful, and on time.',
    reply: { status: 'sent', body: 'Welcome aboard, Iris! Thanks for trusting me with Bean.' },
  },
];

/** Two asks out, one already turned into a review (Kofi's), and two Jack lined up that wait for the owner's flick. */
export const DEMO_REVIEW_ASKS: ReviewAsk[] = [
  { id: 'ra1', customerName: 'Kofi Asante', at: daysAgo(13), status: 'reviewed' },
  { id: 'ra2', customerName: 'Theo Grant', at: daysAgo(5), status: 'sent' },
  { id: 'ra3', customerName: 'Mei Lin', at: daysAgo(3), status: 'sent' },
  { id: 'ra4', customerName: 'Carla Diaz', at: daysAgo(1), status: 'waiting' },
  { id: 'ra5', customerName: 'Felix Moreno', at: daysAgo(1), status: 'waiting' },
];
