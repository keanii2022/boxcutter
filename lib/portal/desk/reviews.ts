// Demo data for the reviews tool. Invented people for the invented demo business; public repo, nothing real.
import type { Review, ReviewAsk } from '../types';
import { tr } from '../lang';

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

export const demoReviews = (): Review[] => [
  {
    id: 'rv1', author: 'Ana R.', stars: 5, source: 'google-business', at: daysAgo(2),
    text: tr('Showed up right on time, the van was spotless, and Olive came back fluffy and calm. Booking again next month.', 'Llegó puntual, la van estaba impecable y Olive volvió esponjosa y tranquila. Ya reservé para el mes que viene.'),
    reply: { status: 'waiting', body: tr('Thank you, Ana! Olive was a total sweetheart the whole time. See you both next month.', '¡Gracias, Ana! Olive fue un amor todo el tiempo. Nos vemos el mes que viene.') },
  },
  {
    id: 'rv2', author: 'Jules M.', stars: 3, source: 'google-business', at: daysAgo(6),
    text: tr('My dog looked great, but the groomer showed up almost an hour late and I had to move a meeting. A heads-up text would have helped.', 'Mi perro quedó muy bien, pero llegaron casi una hora tarde y tuve que mover una reunión. Un mensaje avisando habría ayudado.'),
    reply: {
      status: 'waiting',
      body: tr('Jules, you’re right, and I’m sorry. An hour late with no heads-up isn’t okay when you’ve planned your day around us. I now text every client the moment I’m running behind. Thank you for telling me, and I’d like the chance to make it right.', 'Jules, tienes razón y lo siento. Una hora tarde sin avisar no está bien cuando organizaste tu día por nosotros. Ahora le escribo a cada cliente apenas voy con retraso. Gracias por decírmelo, y me gustaría la oportunidad de compensarte.'),
    },
  },
  {
    id: 'rv3', author: 'Kofi A.', stars: 5, source: 'yelp', at: daysAgo(11),
    text: tr('Our senior lab hates the salon. Grooming in the driveway was a game changer. Gentle, patient, and a fair price.', 'Nuestra labradora ya mayor odia la peluquería. Bañarla en la entrada de la casa lo cambió todo. Suave, paciente y a buen precio.'),
    reply: { status: 'waiting', body: tr('Kofi, that means a lot. Senior pups deserve a slow, quiet groom, and Ruby did so well. Thanks for having me out.', 'Kofi, eso significa mucho. Los perritos mayores merecen un baño lento y tranquilo, y Ruby se portó muy bien. Gracias por recibirme.') },
  },
  {
    id: 'rv4', author: 'Dev P.', stars: 5, source: 'google-business', at: daysAgo(27),
    text: tr('Pepper’s schnauzer cut is always perfect. Easy to book, easy to pay.', 'El corte de schnauzer de Pepper siempre queda perfecto. Fácil de reservar, fácil de pagar.'),
    reply: { status: 'sent', body: tr('Thanks, Dev! Pepper is one of my favorite regulars.', '¡Gracias, Dev! Pepper es de mis clientes fijos favoritos.') },
  },
  {
    id: 'rv5', author: 'Marisol T.', stars: 5, source: 'facebook', at: daysAgo(39),
    text: tr('Two dogs, one visit, zero stress. Even the nail trim went without the usual drama.', 'Dos perros, una visita, cero estrés. Hasta el corte de uñas fue sin el drama de siempre.'),
    reply: { status: 'sent', body: tr('Thank you, Marisol! Both of them were champs.', '¡Gracias, Marisol! Los dos se portaron de campeones.') },
  },
  {
    id: 'rv6', author: 'Ellie W.', stars: 4, source: 'yelp', at: daysAgo(52),
    text: tr('Great groom and super friendly. Took a little longer than quoted, but worth it.', 'Muy buen baño y súper amables. Tardó un poco más de lo cotizado, pero valió la pena.'),
    reply: { status: 'sent', body: tr('Thanks, Ellie! I took my time on the matting, and I’ll give you a better time estimate next visit.', '¡Gracias, Ellie! Me tomé mi tiempo con los nudos, y la próxima vez te doy un tiempo más exacto.') },
  },
  {
    id: 'rv7', author: 'Nate G.', stars: 5, source: 'google-business', at: daysAgo(68),
    text: tr('Every six weeks like clockwork. Our doodle actually gets excited when the van pulls up.', 'Cada seis semanas como reloj. Nuestro doodle hasta se emociona cuando llega la van.'),
    reply: { status: 'sent', body: tr('Nate, that van-pull-up excitement is the best part of my day. Thank you!', 'Nate, esa emoción cuando llega la van es lo mejor de mi día. ¡Gracias!') },
  },
  {
    id: 'rv8', author: 'Iris H.', stars: 5, source: 'facebook', at: daysAgo(84),
    text: tr('First time using a mobile groomer and I’m not going back. Kind, careful, and on time.', 'Primera vez con una peluquería móvil y no vuelvo a la de antes. Amable, cuidadosa y puntual.'),
    reply: { status: 'sent', body: tr('Welcome aboard, Iris! Thanks for trusting me with Bean.', '¡Bienvenida, Iris! Gracias por confiarme a Bean.') },
  },
];

/** Two asks out, one already turned into a review (Kofi's), and two Jack lined up that wait for the owner's flick. */
export const demoReviewAsks = (): ReviewAsk[] => [
  { id: 'ra1', customerName: 'Kofi Asante', at: daysAgo(13), status: 'reviewed' },
  { id: 'ra2', customerName: 'Theo Grant', at: daysAgo(5), status: 'sent' },
  { id: 'ra3', customerName: 'Mei Lin', at: daysAgo(3), status: 'sent' },
  { id: 'ra4', customerName: 'Carla Diaz', at: daysAgo(1), status: 'waiting' },
  { id: 'ra5', customerName: 'Felix Moreno', at: daysAgo(1), status: 'waiting' },
];
