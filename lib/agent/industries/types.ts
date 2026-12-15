import type { ClientConfig, Draft, Language } from '../config.ts';

export type IndustryId = 'home-services' | 'beauty' | 'food';

// Plain data the portal's Needs you can show later: what the customer said and what Jack wants to send.
export interface SampleDraft {
  situation: string;
  customerSaid: string;
  language: Language;
  draft: Draft;
}

export interface IndustrySetup {
  id: IndustryId;
  label: string;
  config: ClientConfig;
  configEs: ClientConfig;
  sampleDrafts: SampleDraft[];
}
