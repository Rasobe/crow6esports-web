import { defineLiveOverlay } from "./live-overlay";

/** Solo toca la escena si ha cambiado algo, para que OBS no parpadee en cada vuelta. */
function patchScene(current: HTMLElement, fresh: HTMLElement): void {
  if (current.className !== fresh.className) current.className = fresh.className;
  if (current.innerHTML !== fresh.innerHTML) current.innerHTML = fresh.innerHTML;
}

defineLiveOverlay("scene-live", ".scene", patchScene);
