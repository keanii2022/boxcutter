import type { ClientConfig } from '../config.ts';
import { WROTE_IN, WROTE_IN_EMAIL } from './people.ts';
import type { IndustrySetup } from './types.ts';

// Starter setup for cleaning, plumbing and HVAC. Name, town and phone stay "xxx" and the prices are invented;
// each client swaps in their own words before launch.
const config: ClientConfig = {
  clientId: 'template-home-services',
  businessName: 'xxx',
  language: 'en',
  trustLevel: 1,
  coldOutreachOkInWriting: null,
  contacts: [],
  approvedLinks: ['xxx.example'],
  approvedAttachments: ['cleaning-checklist.pdf', 'service-area-map.png'],
  approvedStatements: [
    'A standard cleaning for a 2-bedroom home is $120.',
    'Una limpieza estándar para una casa de 2 recámaras cuesta $120.',
    'Our service call fee is $79, and it goes toward the repair if you book it.',
    'La visita de servicio cuesta $79 y se descuenta de la reparación si la agenda.',
    'Estimates are free.',
    'Los presupuestos son gratis.',
    "We're licensed and insured.",
    'Tenemos licencia y seguro.',
    'Parts we install carry a 1-year warranty.',
    'Las piezas que instalamos tienen garantía de 1 año.',
    'We serve xxx and nearby towns.',
    'Damos servicio en xxx y pueblos cercanos.',
    'For an emergency, call us at xxx.',
    'Para una emergencia, llámenos al xxx.',
  ],
  caps: { perHour: 15, perDay: 60 },
  quietHours: { start: '20:00', end: '08:00', timeZone: 'America/Los_Angeles' },
  doNotContact: [],
  paused: false,
};

export const homeServices: IndustrySetup = {
  id: 'home-services',
  label: 'Home services (cleaning, plumbing, HVAC)',
  config,
  configEs: { ...config, clientId: 'template-home-services-es', language: 'es' },
  sampleDrafts: [
    {
      situation: 'New customer asks what a cleaning costs',
      customerSaid: 'Hi, how much for a cleaning? 2 bed 1 bath.',
      language: 'en',
      draft: {
        id: 'home-sample-1',
        to: [WROTE_IN],
        body: 'Hi! A standard cleaning for a 2-bedroom home is $120. Want me to hold a spot this Thursday or Friday?',
        attachments: [],
        ownerApproved: false,
      },
    },
    {
      situation: 'Leaking pipe, customer wants someone today',
      customerSaid: 'My kitchen sink is leaking everywhere, can someone come today??',
      language: 'en',
      draft: {
        id: 'home-sample-2',
        to: [WROTE_IN],
        body: "So sorry, that sounds stressful. Turn off the valve under the sink if you can. I'm checking who's available this afternoon and will text you back in a few minutes.",
        attachments: [],
        ownerApproved: false,
      },
    },
    {
      situation: 'Customer wants a refund after a cleaning they did not like',
      customerSaid: 'The bathroom was barely touched. I want my money back.',
      language: 'en',
      draft: {
        id: 'home-sample-3',
        to: [WROTE_IN],
        body: "I'm sorry the bathroom wasn't right. I've sent this to the owner so they can make it right with you today.",
        attachments: [],
        ownerApproved: false,
      },
    },
    {
      situation: 'Cliente pregunta si dan servicio en su zona',
      customerSaid: 'Hola, ¿van hasta mi colonia? Mi aire acondicionado no enfría.',
      language: 'es',
      draft: {
        id: 'home-sample-4',
        to: [WROTE_IN_EMAIL],
        body: 'Hola, gracias por escribir. Damos servicio en xxx y pueblos cercanos. ¿Me pasa su dirección para confirmar y buscarle un horario?',
        attachments: [],
        ownerApproved: false,
      },
    },
  ],
};
