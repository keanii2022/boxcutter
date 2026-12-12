// Demo data for the quotes tool. Invented people for the invented demo business; public repo, nothing real.
import type { Quote, Trade } from '../types';
import { tr } from '../lang';

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();
const dayOn = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);

export interface PriceBookItem {
  id: string;
  label: string;
  /** Dollars per counted unit (pet, home, yard). */
  price: number;
  /** Phrases that mean this service, matched as whole words. */
  words: string[];
  /** Earns the book's multi-unit discount, if it has one. */
  multi?: boolean;
  /** A visit of its own: next to it, the multi services ("groom" beside "cat") mean this one instead. */
  alone?: boolean;
}

export interface PriceBook {
  /** Order matters: the parser takes the first match and removes those words, so "flea bath" never also counts as a plain bath. */
  items: PriceBookItem[];
  /** Regex alternation of the things a job counts ("two doodles", "two units"). Without it every line is qty 1. */
  units?: string;
  multiDiscount?: { label: string; price: number };
  /** The one job a won lead is counted as until real bookings exist. */
  typical: string;
}

/**
 * Each trade's price list for the demo parser, labels in the current language. The groomer's is Bright Paws
 * Mobile Grooming's. Words list both languages so a quote said in either one parses.
 */
export const priceBookFor = (trade: Trade): PriceBook => priceBooks()[trade];

const priceBooks = (): Record<Trade, PriceBook> => ({
  groomer: {
    items: [
      { id: 'flea', label: tr('Flea bath', 'Baño antipulgas'), price: 70, words: ['flea bath', 'flea treatment', 'fleas', 'flea', 'baño antipulgas', 'antipulgas', 'pulgas', 'pulga'] },
      { id: 'cat', label: tr('Cat groom', 'Arreglo de gato'), price: 85, words: ['cat groom', 'cat grooming', 'cats', 'cat', 'kitty', 'kitten', 'gatos', 'gato', 'gatitos', 'gatito'], alone: true },
      { id: 'teeth', label: tr('Teeth brushing', 'Cepillado de dientes'), price: 15, words: ['brush teeth', 'teeth', 'tooth', 'dental', 'cepillado dental', 'dientes', 'diente'] },
      { id: 'deshed', label: tr('De-shed treatment', 'Tratamiento de muda'), price: 25, words: ['de-shed', 'deshed', 'de shed', 'shedding', 'undercoat', 'pelo muerto', 'deslanado', 'muda'] },
      { id: 'nails', label: tr('Nail trim', 'Corte de uñas'), price: 20, words: ['nail trim', 'nails', 'nail', 'claws', 'corte de uñas', 'uñas', 'uña'] },
      { id: 'puppy', label: tr('Puppy intro groom', 'Primer arreglo de cachorro'), price: 55, words: ['puppy groom', 'first groom', 'puppies', 'puppy', 'cachorros', 'cachorro', 'cachorrito'], multi: true },
      { id: 'full', label: tr('Full groom', 'Arreglo completo'), price: 95, words: ['full groom', 'grooming', 'groom', 'haircut', 'cut', 'arreglo completo', 'baño completo', 'arreglo', 'corte'], multi: true },
      { id: 'bath', label: tr('Bath and brush', 'Baño y cepillado'), price: 60, words: ['bath and brush', 'bath', 'wash', 'brush', 'baño y cepillado', 'baño', 'bañar', 'lavado', 'cepillado'], multi: true },
    ],
    units: 'dogs?|pups?|puppy|puppies|doodles?|poodles?|huskies|husky|labs?|retrievers?|shepherds?|terriers?|schnauzers?|corgis?|goldens?|cats?|kittens?|kitty|kitties|pets?|perros?|perritos?|perritas?|perras?|cachorros?|cachorritos?|gatos?|gatitos?|mascotas?',
    multiDiscount: { label: tr('Second dog discount', 'Descuento por segundo perro'), price: -15 },
    typical: 'full',
  },
  cleaner: {
    items: [
      { id: 'move', label: tr('Move-out clean', 'Limpieza de mudanza'), price: 320, words: ['move-out clean', 'move out clean', 'move-out', 'move out', 'moving out', 'limpieza de mudanza', 'mudanza'] },
      { id: 'deep', label: tr('Deep clean', 'Limpieza profunda'), price: 240, words: ['deep clean', 'deep cleaning', 'deep', 'limpieza profunda', 'profunda'] },
      { id: 'oven', label: tr('Inside the oven', 'Dentro del horno'), price: 40, words: ['oven', 'horno'] },
      { id: 'fridge', label: tr('Inside the fridge', 'Dentro del refri'), price: 35, words: ['fridge', 'refrigerator', 'refrigerador', 'refri', 'nevera'] },
      { id: 'windows', label: tr('Inside windows', 'Ventanas por dentro'), price: 60, words: ['windows', 'window', 'ventanas', 'ventana'] },
      { id: 'standard', label: tr('Standard clean', 'Limpieza estándar'), price: 140, words: ['standard clean', 'regular clean', 'cleaning', 'clean', 'limpieza normal', 'limpieza', 'limpiar'] },
    ],
    units: 'homes?|houses?|apartments?|units?|condos?|offices?|casas?|apartamentos?|departamentos?|oficinas?|unidad|unidades',
    typical: 'standard',
  },
  landscaper: {
    items: [
      { id: 'cleanup', label: tr('Yard cleanup', 'Limpieza de jardín'), price: 180, words: ['yard cleanup', 'cleanup', 'clean-up', 'clean up', 'leaves', 'leaf', 'limpieza de jardín', 'limpieza', 'hojas'] },
      { id: 'hedges', label: tr('Hedge trimming', 'Poda de setos'), price: 75, words: ['hedge trimming', 'trim hedges', 'hedges', 'hedge', 'shrubs', 'setos', 'seto', 'arbustos'] },
      { id: 'tree', label: tr('Tree trim', 'Poda de árbol'), price: 150, words: ['tree trim', 'trees', 'tree', 'árboles', 'árbol'] },
      { id: 'mulch', label: tr('Fresh mulch', 'Mantillo nuevo'), price: 120, words: ['fresh mulch', 'mulching', 'mulch', 'mantillo'] },
      { id: 'aerate', label: tr('Lawn aeration', 'Aireación de césped'), price: 90, words: ['aeration', 'aerate', 'aireación', 'airear'] },
      { id: 'mow', label: tr('Mow and edge', 'Corte y bordes'), price: 55, words: ['mow and edge', 'mowing', 'mow', 'edging', 'edge', 'lawn', 'cortar el pasto', 'cortar', 'pasto', 'césped', 'bordes'] },
    ],
    units: 'yards?|lawns?|properties|lots?|jardines|jardín|patios?|terrenos?',
    typical: 'mow',
  },
  handyman: {
    items: [
      { id: 'tv', label: tr('Mount a TV', 'Montar una TV'), price: 120, words: ['mount a tv', 'mount the tv', 'tv', 'television', 'montar la tv', 'tele', 'televisión'] },
      { id: 'shelves', label: tr('Hang shelves', 'Colgar repisas'), price: 85, words: ['hang shelves', 'shelves', 'shelf', 'repisas', 'repisa', 'estantes', 'estante'] },
      { id: 'drywall', label: tr('Drywall patch', 'Parche de drywall'), price: 140, words: ['drywall patch', 'patch drywall', 'drywall', 'patch', 'hole', 'parche', 'agujero', 'hoyo'] },
      { id: 'paint', label: tr('Paint a room', 'Pintar un cuarto'), price: 350, words: ['paint a room', 'painting', 'paint', 'pintar', 'pintura'] },
      { id: 'faucet', label: tr('Faucet repair', 'Arreglo de llave'), price: 95, words: ['leaky faucet', 'faucet', 'leaky', 'leak', 'sink', 'llave', 'grifo', 'fuga', 'fregadero', 'lavabo'] },
      { id: 'door', label: tr('Door fix', 'Arreglo de puerta'), price: 80, words: ['doors', 'door', 'hinge', 'puertas', 'puerta', 'bisagra'] },
      { id: 'hour', label: tr('Handyman hour', 'Hora de trabajo'), price: 75, words: ['handyman hour', 'odd jobs', 'hours', 'hour', 'horas', 'hora'] },
    ],
    typical: 'faucet',
  },
});

export const typicalTicket = (trade: Trade) => {
  const book = priceBookFor(trade);
  return book.items.find((i) => i.id === book.typical)?.price ?? 0;
};

export const demoQuotes = (): Quote[] => [
  {
    id: 'q1030', number: 1030, customerName: 'Maria Lopez', customerId: 'cu1',
    spoken: tr('Bath and nails for Maria’s dog', 'Baño y uñas para el perro de Maria'),
    items: [
      { id: 'l1', label: tr('Bath and brush', 'Baño y cepillado'), qty: 1, price: 60 },
      { id: 'l2', label: tr('Nail trim', 'Corte de uñas'), qty: 1, price: 20 },
      { id: 'l3', label: tr('Teeth brushing', 'Cepillado de dientes'), qty: 1, price: 15 },
    ],
    stage: 'paid', createdAt: daysAgo(16), sentAt: daysAgo(16), openedAt: daysAgo(15), acceptedAt: daysAgo(15),
    invoicedAt: daysAgo(9), dueOn: dayOn(5), paidAt: daysAgo(6), chasers: [],
  },
  {
    id: 'q1031', number: 1031, customerName: 'Sam Whitaker', customerId: 'cu7',
    spoken: tr('Full groom for two doodles Saturday', 'Arreglo completo para dos doodles el sábado'),
    items: [
      { id: 'l1', label: tr('Full groom', 'Arreglo completo'), qty: 2, price: 95 },
      { id: 'l2', label: tr('Second dog discount', 'Descuento por segundo perro'), qty: 1, price: -15 },
    ],
    stage: 'sent', createdAt: daysAgo(5), sentAt: daysAgo(5),
    chasers: [{
      id: 'c1', at: daysAgo(1), status: 'waiting',
      body: tr('Hi Sam, just checking the quote for the two doodles came through. Happy to hold a Saturday spot for you. Thanks, Bright Paws', 'Hola Sam, solo quería confirmar que te llegó la cotización para los dos doodles. Con gusto te aparto un lugar el sábado. Gracias, Bright Paws'),
    }],
  },
  {
    id: 'q1032', number: 1032, customerName: 'Ben Carter', customerId: 'cu9',
    items: [
      { id: 'l1', label: tr('Full groom', 'Arreglo completo'), qty: 1, price: 95 },
      { id: 'l2', label: tr('De-shed treatment', 'Tratamiento de muda'), qty: 1, price: 25 },
      { id: 'l3', label: tr('Nail trim', 'Corte de uñas'), qty: 1, price: 20 },
    ],
    stage: 'invoiced', createdAt: daysAgo(21), sentAt: daysAgo(21), openedAt: daysAgo(20), acceptedAt: daysAgo(20),
    invoicedAt: daysAgo(18), dueOn: dayOn(-4),
    chasers: [{
      id: 'c1', at: daysAgo(0.2), status: 'waiting',
      body: tr('Hi Ben, a friendly nudge on invoice #1032 for $140. Reply here if anything looks off. Thanks, Bright Paws', 'Hola Ben, un recordatorio amable de la factura #1032 por $140. Respóndeme aquí si algo no cuadra. Gracias, Bright Paws'),
    }],
  },
  {
    id: 'q1033', number: 1033, customerName: 'Tom Okafor', customerId: 'cu4',
    spoken: tr('Bath for Tom’s two huskies', 'Baño para los dos huskies de Tom'),
    items: [{ id: 'l1', label: tr('Bath and brush', 'Baño y cepillado'), qty: 2, price: 60 }],
    stage: 'invoiced', createdAt: daysAgo(14), sentAt: daysAgo(14), openedAt: daysAgo(14), acceptedAt: daysAgo(13),
    invoicedAt: daysAgo(12), dueOn: dayOn(2),
    chasers: [],
  },
  {
    id: 'q1034', number: 1034, customerName: 'Priya Nair', customerId: 'cu8',
    spoken: tr('Full groom and teeth for Priya’s Luna', 'Arreglo completo y dientes para Luna de Priya'),
    items: [
      { id: 'l1', label: tr('Full groom', 'Arreglo completo'), qty: 1, price: 95 },
      { id: 'l2', label: tr('Teeth brushing', 'Cepillado de dientes'), qty: 1, price: 15 },
    ],
    stage: 'accepted', createdAt: daysAgo(3), sentAt: daysAgo(3), openedAt: daysAgo(3), acceptedAt: daysAgo(1),
    chasers: [],
  },
];
