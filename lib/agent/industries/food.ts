import type { ClientConfig } from '../config.ts';
import { WROTE_IN, WROTE_IN_EMAIL } from './people.ts';
import type { IndustrySetup } from './types.ts';

// Starter setup for restaurants and cafes. Name, town and phone stay "xxx" and the prices are invented;
// each client swaps in their own words before launch.
const config: ClientConfig = {
  clientId: 'template-food',
  businessName: 'xxx',
  language: 'en',
  trustLevel: 1,
  coldOutreachOkInWriting: null,
  contacts: [],
  approvedLinks: ['xxx.example'],
  approvedAttachments: ['menu.pdf', 'catering-menu.pdf'],
  approvedStatements: [
    "We're open 11 am to 9 pm, Tuesday through Sunday.",
    'Abrimos de 11 am a 9 pm, de martes a domingo.',
    'Happy hour is 3 to 6 pm with $5 tacos.',
    'La hora feliz es de 3 a 6 pm con tacos a $5.',
    'Parties of 8 or more need a $50 deposit to hold the table.',
    'Los grupos de 8 o más dejan un depósito de $50 para apartar la mesa.',
    'Birthdays get a free dessert with any entrée.',
    'En cumpleaños el postre es gratis con cualquier plato fuerte.',
    'You can order pickup at xxx.example/order.',
    'Puede pedir para llevar en xxx.example/order.',
    "We're at xxx. Call us at xxx.",
    'Estamos en xxx. Llámenos al xxx.',
  ],
  caps: { perHour: 20, perDay: 80 },
  quietHours: { start: '21:00', end: '09:00', timeZone: 'America/Los_Angeles' },
  doNotContact: [],
  paused: false,
};

export const food: IndustrySetup = {
  id: 'food',
  label: 'Food (restaurants, cafes)',
  config,
  configEs: { ...config, clientId: 'template-food-es', language: 'es' },
  sampleDrafts: [
    {
      situation: 'Customer wants a table for 10 on Friday',
      customerSaid: 'Can we get a table for 10 Friday around 7?',
      language: 'en',
      draft: {
        id: 'food-sample-1',
        to: [WROTE_IN],
        body: 'We can do 7:00 Friday for 10. Parties of 8 or more need a $50 deposit to hold the table. Want me to send the details?',
        attachments: [],
        ownerApproved: false,
      },
    },
    {
      situation: 'Customer asks if a dish is safe for a nut allergy',
      customerSaid: 'Does the pad thai have peanuts? My son is allergic.',
      language: 'en',
      draft: {
        id: 'food-sample-2',
        to: [WROTE_IN],
        body: "Thanks for asking first. I'm checking with the kitchen and the owner will text you back before you order.",
        attachments: [],
        ownerApproved: false,
      },
    },
    {
      situation: 'Customer asks for the catering menu',
      customerSaid: 'Do you cater? Office lunch for 25 next month.',
      language: 'en',
      draft: {
        id: 'food-sample-3',
        to: [WROTE_IN],
        body: "We do! Here's our catering menu. What date are you thinking?",
        attachments: ['catering-menu.pdf'],
        ownerApproved: false,
      },
    },
    {
      situation: 'Cliente pregunta el horario',
      customerSaid: '¿A qué hora abren el domingo?',
      language: 'es',
      draft: {
        id: 'food-sample-4',
        to: [WROTE_IN_EMAIL],
        body: 'Hola. Abrimos de 11 am a 9 pm, de martes a domingo. ¡Lo esperamos!',
        attachments: [],
        ownerApproved: false,
      },
    },
  ],
};
