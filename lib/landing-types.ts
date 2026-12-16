export type LandingOffer = {
  slug: string;
  title: string;
  brand: string;
  glyph: string;
  accent: string;
  category: string;
  payoutCents: number;
  minutes: number;
  difficulty: string;
  tagline: string;
  hot?: boolean;
  premium?: boolean;
  kind?: string;
};

export type LandingFaq = {
  question: string;
  answer: string;
};
