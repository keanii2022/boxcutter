import type { ClientConfig } from '../config.ts';
import { KNOWN, WROTE_IN, WROTE_IN_EMAIL } from './people.ts';
import type { IndustrySetup } from './types.ts';

// Starter setup for salons and barbers. Name, town and phone stay "xxx" and the prices are invented;
// each client swaps in their own words before launch.
const config: ClientConfig = {
  clientId: 'template-beauty',
  businessName: 'xxx',
  language: 'en',
  trustLevel: 1,
  coldOutreachOkInWriting: null,
  contacts: [],
  approvedLinks: ['xxx.example'],
  approvedAttachments: ['price-list.pdf', 'aftercare-tips.pdf'],
  approvedStatements: [
    "A women's cut and style is $55.",
    'Un corte y peinado de mujer cuesta $55.',
    "A men's cut is $30.",
    'Un corte de hombre cuesta $30.',
    'Color starts at $90, and the stylist confirms the price at your consult.',
    'El color empieza en $90 y la estilista confirma el precio en la consulta.',
    "Cancel within 24 hours and there's a $20 fee.",
    'Si cancela con menos de 24 horas hay un cargo de $20.',
    'You can book online at xxx.example/book.',
    'Puede reservar en línea en xxx.example/book.',
    "We're in xxx. Call us at xxx.",
    'Estamos en xxx. Llámenos al xxx.',
  ],
  caps: { perHour: 20, perDay: 80 },
  quietHours: { start: '20:00', end: '09:00', timeZone: 'America/Los_Angeles' },
  doNotContact: [],
  paused: false,
};

export const beauty: IndustrySetup = {
  id: 'beauty',
  label: 'Beauty (salons, barbers)',
  config,
  configEs: { ...config, clientId: 'template-beauty-es', language: 'es' },
  sampleDrafts: [
    {
      situation: 'Customer asks for a Saturday haircut',
      customerSaid: 'Any openings Saturday for a cut?',
      language: 'en',
      draft: {
        id: 'beauty-sample-1',
        to: [WROTE_IN],
        body: "Hi! Saturday has a 10:30 and a 2:00 open. A women's cut and style is $55. Which one works?",
        attachments: [],
        ownerApproved: false,
      },
    },
    {
      situation: 'Customer asks what a full color correction costs',
      customerSaid: 'How much to fix a box dye job? It went orange.',
      language: 'en',
      draft: {
        id: 'beauty-sample-2',
        to: [WROTE_IN],
        body: 'Oh no, we can help. Color starts at $90, and the stylist confirms the price at your consult. Want to book a quick consult this week?',
        attachments: [],
        ownerApproved: false,
      },
    },
    {
      situation: 'Regular client is running late',
      customerSaid: 'Running 15 min late, sorry!!',
      language: 'en',
      draft: {
        id: 'beauty-sample-3',
        to: [KNOWN],
        body: "No worries, thanks for the heads up. I'll let your stylist know.",
        attachments: [],
        ownerApproved: false,
      },
    },
    {
      situation: 'Cliente quiere cambiar su cita',
      customerSaid: 'Hola, ¿puedo cambiar mi cita del viernes para el lunes?',
      language: 'es',
      draft: {
        id: 'beauty-sample-4',
        to: [WROTE_IN_EMAIL],
        body: 'Hola, claro. El lunes hay espacio a las 11:00 o a las 4:00. ¿Cuál le queda mejor?',
        attachments: [],
        ownerApproved: false,
      },
    },
  ],
};
