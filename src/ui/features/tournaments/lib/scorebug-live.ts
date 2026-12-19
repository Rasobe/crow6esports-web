import { defineLiveOverlay } from "./live-overlay";

/** Copia el marcador nuevo sobre el que se ve, para que la entrada y la salida se animen. */
function patchScorebug(current: HTMLElement, fresh: HTMLElement): void {
  for (const name of ["class", "data-phase", "aria-hidden"]) {
    const value = fresh.getAttribute(name);
    if (value === null) current.removeAttribute(name);
    else if (current.getAttribute(name) !== value) current.setAttribute(name, value);
  }
  // Al esconderse conserva lo último que enseñaba: si no, se iría vacío
  if (fresh.childElementCount > 0 && current.innerHTML !== fresh.innerHTML) {
    current.innerHTML = fresh.innerHTML;
  }
}

defineLiveOverlay("scorebug-live", ".scorebug", patchScorebug);
