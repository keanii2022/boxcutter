// Every kind of work someone can pick at sign-up, plus the words that change with it.
// `trade` is the nearest of the four sample sets the desk's demo wording is written for;
// `visit` and `person` let shared templates (like the reply helper) talk the owner's language.
import { tr } from './lang';
import { tradeOf } from './trades';
import type { PortalUser, Trade } from './types';

export type Visit = 'appointment' | 'job' | 'order' | 'project' | 'class' | 'booking' | 'session';
export type Person = 'client' | 'customer' | 'patient' | 'student' | 'guest';

export interface Kind {
  label: string;
  group: string;
  trade: Trade;
  visit: Visit;
  person: Person;
}

type Row = [label: string, visit: Visit, person: Person, trade?: Trade];

const GROUPS: [group: string, trade: Trade, rows: Row[]][] = [
  ['Home services', 'handyman', [
    ['Handyman', 'job', 'customer'], ['Plumbing', 'job', 'customer'], ['Electrical', 'job', 'customer'],
    ['Painting', 'job', 'customer'], ['Roofing', 'job', 'customer'], ['HVAC', 'job', 'customer'],
    ['Carpentry', 'job', 'customer'], ['Flooring', 'job', 'customer'], ['Remodeling', 'project', 'customer'],
    ['General contractor', 'project', 'customer'], ['Locksmith', 'job', 'customer'], ['Appliance repair', 'job', 'customer'],
    ['Moving', 'job', 'customer'], ['Junk removal', 'job', 'customer'], ['Pest control', 'job', 'customer'],
    ['Solar install', 'project', 'customer'], ['Pressure washing', 'job', 'customer'], ['Garage doors', 'job', 'customer'],
    ['Window install', 'job', 'customer'], ['Pool service', 'job', 'customer'], ['Tile and stone', 'job', 'customer'],
  ]],
  ['Cleaning', 'cleaner', [
    ['House cleaning', 'appointment', 'client'], ['Office cleaning', 'job', 'client'], ['Move-out cleaning', 'job', 'client'],
    ['Carpet cleaning', 'job', 'customer'], ['Window cleaning', 'job', 'customer'], ['Airbnb turnover', 'job', 'client'],
    ['Laundry and ironing', 'order', 'customer'], ['Car detailing', 'appointment', 'customer'], ['Organizing', 'session', 'client'],
    ['Commercial cleaning', 'job', 'client'], ['Deep cleaning', 'job', 'client'], ['Janitorial', 'job', 'client'],
    ['Post-construction cleaning', 'job', 'client'],
  ]],
  ['Outdoor', 'landscaper', [
    ['Landscaping', 'job', 'customer'], ['Lawn care', 'job', 'customer'], ['Tree service', 'job', 'customer'],
    ['Gardening', 'job', 'customer'], ['Irrigation', 'job', 'customer'], ['Fencing', 'project', 'customer'],
    ['Snow removal', 'job', 'customer'], ['Hardscaping', 'project', 'customer'],
  ]],
  ['Pets', 'groomer', [
    ['Pet grooming', 'appointment', 'client'], ['Dog walking', 'booking', 'client'], ['Pet sitting', 'booking', 'client'],
    ['Dog training', 'session', 'client'], ['Boarding and daycare', 'booking', 'client'], ['Mobile vet', 'appointment', 'client'],
  ]],
  ['Beauty', 'groomer', [
    ['Hair salon', 'appointment', 'client'], ['Barber', 'appointment', 'client'], ['Nails', 'appointment', 'client'],
    ['Lashes and brows', 'appointment', 'client'], ['Makeup artist', 'booking', 'client'], ['Skin care', 'appointment', 'client'],
    ['Tattoo', 'appointment', 'client'], ['Piercing', 'appointment', 'client'], ['Waxing', 'appointment', 'client'],
    ['Braiding', 'appointment', 'client'], ['Spray tan', 'appointment', 'client'],
  ]],
  ['Health and wellness', 'groomer', [
    ['Massage', 'appointment', 'client'], ['Chiropractor', 'appointment', 'patient'], ['Physical therapy', 'appointment', 'patient'],
    ['Acupuncture', 'appointment', 'patient'], ['Dentist', 'appointment', 'patient'], ['Therapist', 'session', 'client'],
    ['Nutritionist', 'session', 'client'], ['Med spa', 'appointment', 'client'], ['Home care', 'booking', 'client'],
    ['Doula', 'booking', 'client'],
  ]],
  ['Fitness', 'groomer', [
    ['Personal trainer', 'session', 'client'], ['Yoga studio', 'class', 'student'], ['Pilates', 'class', 'student'],
    ['Martial arts', 'class', 'student'], ['Gym', 'class', 'customer'], ['Dance studio', 'class', 'student'],
    ['Swim lessons', 'class', 'student'],
  ]],
  ['Food and drink', 'handyman', [
    ['Restaurant', 'order', 'guest'], ['Cafe', 'order', 'customer'], ['Bakery', 'order', 'customer'],
    ['Food truck', 'order', 'customer'], ['Catering', 'booking', 'client'], ['Private chef', 'booking', 'client'],
    ['Meal prep', 'order', 'customer'], ['Bar', 'booking', 'guest'], ['Cake maker', 'order', 'customer'],
    ['Coffee cart', 'booking', 'client'],
  ]],
  ['Shops and makers', 'handyman', [
    ['Boutique', 'order', 'customer'], ['Florist', 'order', 'customer'], ['Online shop', 'order', 'customer'],
    ['Jewelry', 'order', 'customer'], ['Candles and soap', 'order', 'customer'], ['Print shop', 'order', 'customer'],
    ['Thrift and vintage', 'order', 'customer'], ['Tailor', 'order', 'customer'], ['Shoe repair', 'order', 'customer'],
    ['Bike shop', 'order', 'customer'], ['Phone repair', 'order', 'customer'],
  ]],
  ['Auto', 'handyman', [
    ['Auto repair', 'appointment', 'customer'], ['Mobile mechanic', 'job', 'customer'], ['Tires', 'appointment', 'customer'],
    ['Towing', 'job', 'customer'], ['Window tint', 'appointment', 'customer'], ['Body shop', 'job', 'customer'],
  ]],
  ['Events and creative', 'handyman', [
    ['Photographer', 'booking', 'client'], ['Videographer', 'booking', 'client'], ['DJ', 'booking', 'client'],
    ['Event planner', 'project', 'client'], ['Wedding planner', 'project', 'client'], ['Party rentals', 'booking', 'customer'],
    ['Musician', 'booking', 'client'], ['Graphic design', 'project', 'client'], ['Web design', 'project', 'client'],
    ['Interior design', 'project', 'client'], ['Rapper', 'booking', 'client'], ['Singer', 'booking', 'client'],
    ['Band', 'booking', 'client'], ['Music producer', 'session', 'client'], ['Content creator', 'project', 'client'],
    ['Podcaster', 'project', 'client'], ['Comedian', 'booking', 'client'], ['Artist', 'project', 'client'],
  ]],
  ['Lessons and care', 'handyman', [
    ['Tutoring', 'session', 'student'], ['Music lessons', 'class', 'student'], ['Driving school', 'class', 'student'],
    ['Childcare', 'booking', 'client'], ['Nanny', 'booking', 'client'], ['Language lessons', 'class', 'student'],
    ['Art classes', 'class', 'student'],
  ]],
  ['Professional', 'handyman', [
    ['Bookkeeping', 'project', 'client'], ['Tax prep', 'appointment', 'client'], ['Real estate', 'appointment', 'client'],
    ['Insurance', 'appointment', 'client'], ['Notary', 'appointment', 'client'], ['Consulting', 'project', 'client'],
    ['Lawyer', 'appointment', 'client'], ['Property management', 'job', 'client'], ['Travel agent', 'booking', 'client'],
    ['Freelancer', 'project', 'client'],
  ]],
];

export const KINDS: Kind[] = GROUPS.flatMap(([group, trade, rows]) =>
  rows.map(([label, visit, person, own]) => ({ label, group, trade: own ?? trade, visit, person })));

// Spanish names for the labels and groups above. The English label stays the key: it's what gets saved
// and what the tools match on, so only the words shown on screen change.
const SPANISH: Record<string, string> = {
  'Home services': 'Servicios para el hogar',
  'Cleaning': 'Limpieza',
  'Outdoor': 'Exteriores',
  'Pets': 'Mascotas',
  'Beauty': 'Belleza',
  'Health and wellness': 'Salud y bienestar',
  'Fitness': 'Ejercicio',
  'Food and drink': 'Comida y bebida',
  'Shops and makers': 'Tiendas y artesanos',
  'Auto': 'Autos',
  'Events and creative': 'Eventos y creativos',
  'Lessons and care': 'Clases y cuidado',
  'Professional': 'Profesionales',
  'Idea': 'Idea',
  'Other': 'Otro',
  'Handyman': 'Reparaciones del hogar',
  'Plumbing': 'Plomería',
  'Electrical': 'Electricidad',
  'Painting': 'Pintura',
  'Roofing': 'Techos',
  'HVAC': 'Aire acondicionado y calefacción',
  'Carpentry': 'Carpintería',
  'Flooring': 'Pisos',
  'Remodeling': 'Remodelación',
  'General contractor': 'Contratista general',
  'Locksmith': 'Cerrajería',
  'Appliance repair': 'Reparación de electrodomésticos',
  'Moving': 'Mudanzas',
  'Junk removal': 'Retiro de basura',
  'Pest control': 'Control de plagas',
  'Solar install': 'Instalación solar',
  'Pressure washing': 'Lavado a presión',
  'Garage doors': 'Puertas de garaje',
  'Window install': 'Instalación de ventanas',
  'Pool service': 'Mantenimiento de albercas',
  'Tile and stone': 'Azulejo y piedra',
  'House cleaning': 'Limpieza de casas',
  'Office cleaning': 'Limpieza de oficinas',
  'Move-out cleaning': 'Limpieza de mudanza',
  'Carpet cleaning': 'Limpieza de alfombras',
  'Window cleaning': 'Limpieza de ventanas',
  'Airbnb turnover': 'Limpieza de Airbnb',
  'Laundry and ironing': 'Lavandería y planchado',
  'Car detailing': 'Detallado de autos',
  'Organizing': 'Organización',
  'Landscaping': 'Jardinería',
  'Lawn care': 'Cuidado de pasto',
  'Tree service': 'Servicio de árboles',
  'Gardening': 'Jardines',
  'Irrigation': 'Riego',
  'Fencing': 'Cercas',
  'Snow removal': 'Retiro de nieve',
  'Hardscaping': 'Patios y muros',
  'Pet grooming': 'Estética de mascotas',
  'Dog walking': 'Paseo de perros',
  'Pet sitting': 'Cuidado de mascotas',
  'Dog training': 'Entrenamiento de perros',
  'Boarding and daycare': 'Hotel y guardería de mascotas',
  'Mobile vet': 'Veterinario a domicilio',
  'Hair salon': 'Salón de belleza',
  'Barber': 'Barbería',
  'Nails': 'Uñas',
  'Lashes and brows': 'Pestañas y cejas',
  'Makeup artist': 'Maquillaje',
  'Skin care': 'Cuidado de la piel',
  'Tattoo': 'Tatuajes',
  'Piercing': 'Perforaciones',
  'Waxing': 'Depilación',
  'Braiding': 'Trenzas',
  'Spray tan': 'Bronceado en spray',
  'Massage': 'Masajes',
  'Chiropractor': 'Quiropráctico',
  'Physical therapy': 'Fisioterapia',
  'Acupuncture': 'Acupuntura',
  'Dentist': 'Dentista',
  'Therapist': 'Terapeuta',
  'Nutritionist': 'Nutriólogo',
  'Med spa': 'Spa médico',
  'Home care': 'Cuidado en casa',
  'Doula': 'Doula',
  'Personal trainer': 'Entrenador personal',
  'Yoga studio': 'Estudio de yoga',
  'Pilates': 'Pilates',
  'Martial arts': 'Artes marciales',
  'Gym': 'Gimnasio',
  'Dance studio': 'Estudio de baile',
  'Swim lessons': 'Clases de natación',
  'Restaurant': 'Restaurante',
  'Cafe': 'Cafetería',
  'Bakery': 'Panadería',
  'Food truck': 'Food truck',
  'Catering': 'Banquetes',
  'Private chef': 'Chef privado',
  'Meal prep': 'Comidas preparadas',
  'Bar': 'Bar',
  'Cake maker': 'Pasteles',
  'Coffee cart': 'Carrito de café',
  'Boutique': 'Boutique',
  'Florist': 'Florería',
  'Online shop': 'Tienda en línea',
  'Jewelry': 'Joyería',
  'Candles and soap': 'Velas y jabones',
  'Print shop': 'Imprenta',
  'Thrift and vintage': 'Segunda mano y vintage',
  'Tailor': 'Sastrería',
  'Shoe repair': 'Reparación de calzado',
  'Bike shop': 'Taller de bicis',
  'Phone repair': 'Reparación de celulares',
  'Auto repair': 'Taller mecánico',
  'Mobile mechanic': 'Mecánico a domicilio',
  'Tires': 'Llantas',
  'Towing': 'Grúas',
  'Window tint': 'Polarizado',
  'Body shop': 'Hojalatería y pintura',
  'Photographer': 'Fotógrafo',
  'Videographer': 'Videógrafo',
  'DJ': 'DJ',
  'Event planner': 'Organizador de eventos',
  'Wedding planner': 'Organizador de bodas',
  'Party rentals': 'Renta para fiestas',
  'Musician': 'Músico',
  'Graphic design': 'Diseño gráfico',
  'Web design': 'Diseño web',
  'Interior design': 'Diseño de interiores',
  'Tutoring': 'Tutorías',
  'Music lessons': 'Clases de música',
  'Driving school': 'Escuela de manejo',
  'Childcare': 'Cuidado de niños',
  'Nanny': 'Niñera',
  'Language lessons': 'Clases de idiomas',
  'Art classes': 'Clases de arte',
  'Bookkeeping': 'Contabilidad',
  'Tax prep': 'Preparación de impuestos',
  'Real estate': 'Bienes raíces',
  'Insurance': 'Seguros',
  'Notary': 'Notaría',
  'Consulting': 'Consultoría',
  'Lawyer': 'Abogado',
  'Property management': 'Administración de propiedades',
  'Travel agent': 'Agente de viajes',
  'Just an idea for now': 'Por ahora solo es una idea',
  'Any kind of work': 'Cualquier tipo de trabajo',
  'No business, just me': 'Sin negocio, solo yo',
  'Personal': 'Personal',
  'Commercial cleaning': 'Limpieza comercial',
  'Deep cleaning': 'Limpieza profunda',
  'Janitorial': 'Conserjería',
  'Post-construction cleaning': 'Limpieza post-construcción',
  'Rapper': 'Rapero',
  'Singer': 'Cantante',
  'Band': 'Banda',
  'Music producer': 'Productor musical',
  'Content creator': 'Creador de contenido',
  'Podcaster': 'Podcaster',
  'Comedian': 'Comediante',
  'Artist': 'Artista',
  'Freelancer': 'Freelancer',
};

/** A kind's name in the current language; typed-in kinds show as typed. */
export const kindName = (kind: Kind) => tr(kind.label, SPANISH[kind.label] ?? kind.label);
/** The kind's name in English and Spanish, whatever language the app is in. */
export const kindNames = (kind: Kind): [en: string, es: string] => [kind.label, SPANISH[kind.label] ?? kind.label];
export const groupName = (group: string) => tr(group, SPANISH[group] ?? group);

/** The handful shown before they type anything. */
export const POPULAR = ['House cleaning', 'Handyman', 'Hair salon', 'Landscaping', 'Pet grooming', 'Bakery'];

/** For someone who hasn't started yet: the picker's "Just an idea for now". */
export const IDEA_KIND: Kind = { label: 'Just an idea for now', group: 'Idea', trade: 'handyman', visit: 'job', person: 'customer' };

/** A /tools visitor who skipped the picker: neutral words instead of a guessed trade. */
export const ANY_KIND: Kind = { label: 'Any kind of work', group: 'Other', trade: 'handyman', visit: 'job', person: 'customer' };

/** True once they've said what they do (picked, typed, or a known trade). */
export const hasOwnKind = (user: PortalUser | null | undefined) => Boolean(user?.kinds?.length || user?.kind || user?.trade);

/** For someone using the tools for themselves, with no business behind it. */
export const PERSONAL_KIND: Kind = { label: 'No business, just me', group: 'Personal', trade: 'handyman', visit: 'appointment', person: 'client' };

/** Picks that stand alone: choosing one clears the others, since "no business" can't sit beside "Plumbing". */
export const isSoloKind = (kind: Kind) => kind.label === IDEA_KIND.label || kind.label === PERSONAL_KIND.label;

/** How many kinds of work one owner can pick at sign-up. */
export const MAX_KINDS = 6;

export const kindByLabel = (label: string | undefined): Kind | undefined =>
  label === IDEA_KIND.label ? IDEA_KIND : label === PERSONAL_KIND.label ? PERSONAL_KIND : KINDS.find((k) => k.label === label);

/** Their own words when nothing in the list fits; the sample wording falls back to general. */
export const customKind = (label: string): Kind => ({ label, group: 'Other', trade: 'handyman', visit: 'job', person: 'customer' });

const norm = (s: string) => s.normalize('NFD').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();

/** Word-start matches first ("dog" finds Dog walking before Hot dog cart), then anywhere. */
export function searchKinds(query: string, limit = 6): Kind[] {
  const q = norm(query);
  if (!q) return [];
  const starts: Kind[] = [];
  const inside: Kind[] = [];
  for (const k of KINDS) {
    // Both languages, so a bilingual owner finds "Plumbing" by typing either word.
    const names = [norm(k.label), norm(SPANISH[k.label] ?? '')];
    const hay = `${names.join(' ')} ${norm(k.group)} ${norm(SPANISH[k.group] ?? '')}`;
    if (names.some((name) => name && (name.startsWith(q) || name.split(' ').some((w) => w.startsWith(q))))) starts.push(k);
    else if (hay.includes(q)) inside.push(k);
  }
  return [...starts, ...inside].slice(0, limit);
}

// When they never picked a kind of work, the trade the portal already guessed stands in for it.
const TRADE_KIND: Record<Trade, string> = { groomer: 'Pet grooming', cleaner: 'House cleaning', landscaper: 'Landscaping', handyman: 'Handyman' };

/** The words a tool should use for this owner: their picked kind of work, else their guessed trade. */
export function kindOf(user: PortalUser | null): Kind {
  const labels = user?.kinds?.length ? user.kinds : user?.kind ? [user.kind] : [];
  const picked = labels.map((label) => kindByLabel(label) ?? customKind(label));
  // Several picks: any health kind wins, so a public reply never confirms someone was seen there.
  if (picked.length) return picked.find((k) => isHealthKind(k)) ?? picked[0];
  return kindByLabel(TRADE_KIND[tradeOf(user)]) ?? customKind('General');
}

// Typed-in kinds land in 'Other', so their own words are checked too.
const HEALTH_WORDS = /\b(doctor|clinic|medical|medicine|dent|dental|ortho|chiro|therap|counsel|psych|mental|nurs|physio|optom|pediatr|dermat|health|wellness|midwi|doula)/i;

/** Medical and mental-health work, where a public reply must never confirm someone was seen there. */
export const isHealthKind = (kind: Kind) => kind.group === 'Health and wellness' || kind.person === 'patient' || HEALTH_WORDS.test(kind.label);
