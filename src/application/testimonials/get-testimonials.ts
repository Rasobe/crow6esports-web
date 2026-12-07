import type {
  Testimonial,
  TestimonialHighlight,
  TestimonialLocale,
  TestimonialRating,
} from "@/domain/testimonials/testimonial";

export interface TestimonialView {
  id: string;
  author: string;
  affiliation?: string;
  quote: string;
  highlight?: TestimonialHighlight;
  rating?: TestimonialRating;
}

export function getTestimonials(
  testimonials: readonly Testimonial[],
  locale: TestimonialLocale,
): TestimonialView[] {
  return testimonials.map(({ quote, ...rest }) => ({ ...rest, quote: quote[locale] }));
}
