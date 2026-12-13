// The captions Jack "writes" for a photo, one per tone. Real captioning comes with the backend; the demo picks from these.
import { getLang } from '@/lib/portal/lang';
import type { Post, Trade } from '@/lib/portal/types';
import type { DemoPhotoKey } from './DemoPhotos';

export type Tone = 'warm' | 'playful' | 'short';
export const TONES: { id: Tone; label: string; es: string }[] = [
  { id: 'warm', label: 'Warm', es: 'Cálido' },
  { id: 'playful', label: 'Playful', es: 'Divertido' },
  { id: 'short', label: 'Short', es: 'Corto' },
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

const BY_PHOTO_ES: Record<DemoPhotoKey, Captions> = {
  'demo:dog': {
    warm: 'Olive salió de la van suavecita como una nube y el doble de orgullosa. Gracias por confiarme a tu niña. Tengo citas esta semana en Noe Valley.',
    playful: 'Última hora: perrita local alcanza el máximo nivel de esponjosidad. Olive quiere que todos sepan que ahora es una nube. ¿Te toca?',
    short: 'Recién arreglada, puro esponjoso. Citas esta semana.',
  },
  'demo:van': {
    warm: 'Aquí pasa la magia, justo frente a tu casa. Tranquilo, limpio y sin viajes en carro para tu perrito. Tengo citas por toda la ciudad esta semana.',
    playful: 'La van de las pelusas va en camino. Si la ves, saluda. Si tu perro la ve, prepárate para la emoción. Ya estoy agendando.',
    short: 'Tu entrada, nuestro spa. Citas toda la semana.',
  },
  'demo:split': {
    warm: 'El mismo perro dulce, una tarde tranquila. Biscuit tuvo paciencia con cada nudo y se fue más ligero en todos los sentidos.',
    playful: 'Antes: bola de pelos. Después: listo para la pasarela. Biscuit entró en su etapa de protagonista.',
    short: 'Antes y después. Una tarde tranquila.',
  },
  'demo:spa': {
    warm: 'Día de spa para la banda del fin de semana. Baño tibio, facial de arándano, uñas listas y cero viajes en carro. Quedan pocos lugares.',
    playful: 'Burbujas, turbante de toalla y nada de drama. Hay días de spa el fin de semana, trae a tu perro que odia bañarse.',
    short: 'Spa de fin de semana. Quedan pocos lugares.',
  },
  'demo:kitchen': {
    warm: 'Barras despejadas, gabinetes limpios, cada rincón listo. No hay nada como entrar a una cocina recién limpiada a fondo. Tengo dos espacios esta semana.',
    playful: 'Esta cocina está tan limpia que casi te pide que cocines. (O que pidas comida y la admires.) Ya estoy agendando.',
    short: 'Limpieza a fondo, bien hecha. Espacios esta semana.',
  },
  'demo:cleaner-van': {
    warm: 'Cargada y en camino. Llevo todos mis productos, así que no tienes que comprar nada. Tengo citas por toda la ciudad esta semana.',
    playful: 'Si ves esta van, alguien está por llegar a una casa muy feliz. Ya estoy agendando.',
    short: 'Productos incluidos. Citas toda la semana.',
  },
  'demo:counter-split': {
    warm: 'La misma barra, una tarde con cuidado. Cada migaja, marca y mancha, fuera. Este mes tengo lugar para mudanzas y limpiezas a fondo.',
    playful: 'Antes: escena del crimen. Después: sala de exhibición. Tu barra puede ser la siguiente.',
    short: 'Antes y después. Una tarde.',
  },
  'demo:caddy': {
    warm: 'Todo listo para las casas de mañana. Los mismos productos suaves en cada visita, seguros para niños y mascotas. Quedan pocos espacios.',
    playful: 'Mi kit está listo para pelear con tu mugre. Quedan pocos lugares esta semana.',
    short: 'Todo listo. Quedan pocos lugares.',
  },
  'demo:lawn': {
    warm: 'Franjas frescas y bordes limpios para empezar el fin de semana. Tengo lugar para corte semanal o cada dos semanas en tu colonia.',
    playful: 'Estas franjas están más derechas que mi letra. ¿Sigue la tuya? Ya estoy agendando.',
    short: 'Pasto recién cortado, bordes limpios. Ya estoy agendando.',
  },
  'demo:landscaper-van': {
    warm: 'La camioneta va cargada y esta semana pasa por Noe Valley y Bernal. Corte, setos, limpiezas. Responde para entrar en la ruta.',
    playful: 'Si oyes una podadora, seguro soy yo. ¡Saluda! Citas esta semana.',
    short: 'En tu calle esta semana. Ya estoy agendando.',
  },
  'demo:hedge-split': {
    warm: 'Este seto no veía unas tijeras desde hace un año. Una mañana después, está en forma otra vez. Ya estoy agendando limpiezas de primavera.',
    playful: 'Antes: monstruo de arbusto. Después: cajita ordenada. Me encanta este trabajo.',
    short: 'Antes y después. Una mañana.',
  },
  'demo:flowers': {
    warm: 'Mantillo nuevo y una jardinera de flores al frente. Los cambios pequeños dan una gran primera impresión. Tengo lugar para plantar este mes.',
    playful: 'Traje el color. Los vecinos bajan el paso para verla. ¿Quieres una así?',
    short: 'Jardinera nueva. Hay lugar para plantar.',
  },
  'demo:shelves': {
    warm: 'Tele montada, cables escondidos, repisas niveladas. Una pared limpia hace que todo el cuarto se vea terminado. Espacios esta semana.',
    playful: '¿Nivelado? Listo. ¿Cables? Desaparecidos. ¿La sala? Mejorada. ¿Quién sigue?',
    short: 'Tele y repisas puestas. Espacios esta semana.',
  },
  'demo:handyman-van': {
    warm: 'Herramientas cargadas y listas para tu lista de arreglos. Los trabajos chicos son bienvenidos, con gusto hago varios en una visita.',
    playful: 'Esta van funciona con café y listas de arreglos. Mándame la tuya.',
    short: 'Trabajos chicos bienvenidos. Citas esta semana.',
  },
  'demo:wall-split': {
    warm: 'Un hoyo así es fácil de dejar de ver. Resanado, lijado y pintado en una tarde, y ahora ni se nota.',
    playful: 'Antes: perilla contra pared. Después: gana la pared. Ya estoy agendando resanes de tablaroca.',
    short: 'Resanado y pintado. Una tarde.',
  },
  'demo:toolbox': {
    warm: 'Todo empacado para mañana. Puertas, llaves de agua, repisas, lo que tengas en tu lista. Quedan pocos espacios esta semana.',
    playful: 'Caja de herramientas: lista. Lista de arreglos: venga. Quedan pocos espacios.',
    short: 'Listo para tu lista. Espacios esta semana.',
  },
};

const OWN_PHOTO_ES: Record<Trade, Captions> = {
  groomer: {
    warm: 'Otro perrito feliz, arreglado en casa. Gracias por dejarme ser parte de su rutina. Tengo unos espacios esta semana.',
    playful: 'Recién arreglado y lo sabe perfectamente. ¿Quién sigue? Unos espacios esta semana.',
    short: 'Arreglo fresco, frente a tu casa. Espacios esta semana.',
  },
  cleaner: {
    warm: 'Otra casa brillando y lista para el fin de semana. Gracias por confiarme tu espacio. Tengo unos espacios esta semana.',
    playful: 'Tan limpio que podrías comer en el piso. (Mejor usa un plato.) Unos espacios esta semana.',
    short: 'Limpieza fresca, bien hecha. Espacios esta semana.',
  },
  landscaper: {
    warm: 'Otro jardín en su mejor momento. Gracias por dejarme cuidarlo. Tengo unos espacios en la ruta esta semana.',
    playful: 'Este jardín tuvo su cambio de look. El tuyo puede ser el siguiente. Unos espacios esta semana.',
    short: 'Jardín bien hecho. Espacios esta semana.',
  },
  handyman: {
    warm: 'Otra lista de arreglos terminada. Gracias por confiar en mí en tu casa. Tengo unos espacios esta semana.',
    playful: 'Una cosa más arreglada, una molestia menos. ¿Quién sigue?',
    short: 'Arreglado y listo. Espacios esta semana.',
  },
};

export function captionFor(photo: string | undefined, tone: Tone, trade: Trade): string {
  const es = getLang() === 'es';
  const set = photo && photo in BY_PHOTO
    ? (es ? BY_PHOTO_ES : BY_PHOTO)[photo as DemoPhotoKey]
    : (es ? OWN_PHOTO_ES : OWN_PHOTO)[trade];
  return set[tone];
}
