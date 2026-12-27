import { defineLiveOverlay } from "./live-overlay";

/** El contenedor se conserva: lleva puesta la escala que le ha dado `bracket-overlay`. */
defineLiveOverlay("bracket-live", ".bracket-overlay__content", (current, fresh) => {
  if (current.innerHTML !== fresh.innerHTML) current.innerHTML = fresh.innerHTML;
});
