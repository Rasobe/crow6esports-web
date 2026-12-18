/** `power3.out` expressed as a cubic bezier. */
export const EASE_OUT = "cubic-bezier(0.215, 0.61, 0.355, 1)";

export const REVEAL = { distance: 24, duration: 700, stagger: 80 } as const;
export const COUNTER_DURATION = 1400;

export const MOTION_ATTRIBUTE = "data-motion";
export const REVEALED_CLASS = "is-revealed";
export const REVEAL_SELECTOR = "[data-reveal]";
export const COUNTER_SELECTOR = "[data-count-to]";
export const IMAGE_FADE_SELECTOR = "img[data-fade]";
/** "" si ya estaba al arrancar (sin animación); "late" si llegó después (entra con fundido). */
export const IMAGE_LOADED_ATTRIBUTE = "data-loaded";
