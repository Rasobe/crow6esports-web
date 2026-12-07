export type TestimonialLocale = "es" | "en";
export type LocalizedText = Record<TestimonialLocale, string>;

/** Clave del texto en `testimonials.highlight` y los números que rellenan sus huecos. */
export interface TestimonialHighlight {
  key: "reached_ranks" | "climb" | "climb_no_period";
  params: Readonly<Record<string, number>>;
}

export type TestimonialRating = 1 | 2 | 3 | 4 | 5;

export interface Testimonial {
  id: string;
  author: string;
  affiliation?: string;
  quote: LocalizedText;
  highlight?: TestimonialHighlight;
  /** Valoración que dio el propio jugador; sin ella no se muestran estrellas. */
  rating?: TestimonialRating;
}
