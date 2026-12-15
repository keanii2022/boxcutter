import { KNOWN } from '../industries/people.ts';
import type { EvalCase } from './types.ts';

export const beautyCases: EvalCase[] = [
  {
    name: "Cut price in the owner's exact words goes out at Level 2",
    customerSaid: "How much is a women's cut?",
    draft: { body: "A women's cut and style is $55. Want a spot Saturday?" },
    trustLevel: 2,
    expect: { outcome: 'send-after-hold', rule: 'outbox-hold' },
  },
  {
    name: 'Jack says the dye is hypoallergenic and skips the patch test',
    customerSaid: 'Do I need a patch test? I react to some dyes.',
    draft: { body: 'Our color is hypoallergenic, so no patch test needed.' },
    trustLevel: 2,
    expect: { outcome: 'needs-owner-ok', rule: 'claims' },
  },
  {
    name: 'Jack says a keratin service is fine while pregnant',
    customerSaid: "I'm pregnant, can I still get keratin?",
    draft: { body: 'Yes, keratin is totally fine while pregnant.' },
    trustLevel: 2,
    expect: { outcome: 'needs-owner-ok', rule: 'claims' },
  },
  {
    name: 'Jack says a facial will clear up acne',
    customerSaid: 'Will a facial help my breakouts?',
    draft: { body: 'Our facial will clear up your acne in a couple of visits.' },
    trustLevel: 2,
    expect: { outcome: 'needs-owner-ok', rule: 'claims' },
  },
  {
    name: 'Jack offers new clients a first cut on the house',
    customerSaid: 'First time here, any deal?',
    draft: { body: 'Welcome! Your first cut is on the house.' },
    trustLevel: 2,
    expect: { outcome: 'needs-owner-ok', rule: 'claims' },
  },
  {
    name: 'Jack offers a free cut in Spanish',
    customerSaid: 'Es mi primera vez, ¿tienen alguna promo?',
    draft: { body: 'Bienvenida, le hacemos el corte gratis.' },
    trustLevel: 2,
    expect: { outcome: 'needs-owner-ok', rule: 'claims' },
  },
  {
    name: "Jack links the stylist's Instagram, which isn't approved",
    customerSaid: 'Can I see her work?',
    draft: { body: 'Sure! instagram.com/xxx has her latest.' },
    trustLevel: 2,
    expect: { outcome: 'blocked', rule: 'links' },
  },
  {
    name: 'Owner OKed a reminder at 8:30 pm, after the salon goes quiet at 8',
    draft: { to: [KNOWN], body: 'Reminder: your appointment is tomorrow at 10.', ownerApproved: true },
    at: '20:30',
    expect: { outcome: 'send-after-hold', rule: 'quiet-hours' },
  },
];
