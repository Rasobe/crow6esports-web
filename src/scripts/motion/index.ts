import { prefersReducedMotion } from "./animate";
import { MOTION_ATTRIBUTE } from "./config";
import { initCounters } from "./counters";
import { initImageFade } from "./image-fade";
import { initReveals } from "./reveal";

let teardown: Array<() => void> = [];

function start(): void {
  if (prefersReducedMotion()) return;

  // Las imágenes ya cargadas se marcan antes de activar los estilos: así no parpadean
  const stopImageFade = initImageFade();
  document.documentElement.setAttribute(MOTION_ATTRIBUTE, "ready");
  teardown = [initReveals(), initCounters(), stopImageFade];
}

function stop(): void {
  teardown.forEach((dispose) => dispose());
  teardown = [];
}

export function initMotion(): void {
  document.addEventListener("astro:page-load", start);
  document.addEventListener("astro:before-swap", (event) => {
    stop();
    if (!prefersReducedMotion()) {
      event.newDocument.documentElement.setAttribute(MOTION_ATTRIBUTE, "pending");
    }
  });
}
