import type { ClientConfig } from './config.ts';

// Invented business for tests and demos. 555-01xx numbers and .example domains are reserved for fiction.
export const sampleClient: ClientConfig = {
  clientId: 'sample-harborline-bikes',
  businessName: 'Harborline Bikes',
  language: 'en',
  trustLevel: 2,
  coldOutreachOkInWriting: null,
  contacts: ['+1 415-555-0134', '(415) 555-0178', 'ana.rider@example.com'],
  approvedLinks: ['harborlinebikes.example', 'https://maps.example.com/harborline'],
  approvedAttachments: ['tune-up-checklist.pdf', 'winter-hours.png'],
  approvedStatements: [
    'A basic tune-up is $85.',
    'Flat fixes are $20 plus the tube.',
    'Every repair comes with a 30-day guarantee on our labor.',
  ],
  caps: { perHour: 20, perDay: 100 },
  quietHours: { start: '21:00', end: '08:00', timeZone: 'America/Los_Angeles' },
  doNotContact: ['+1 415-555-0199'],
  paused: false,
};
