import { defineLiveOverlay } from "./live-overlay";

defineLiveOverlay("logo-live", ".logo-overlay", (current, fresh) => {
  if (current.innerHTML !== fresh.innerHTML) current.innerHTML = fresh.innerHTML;
});
