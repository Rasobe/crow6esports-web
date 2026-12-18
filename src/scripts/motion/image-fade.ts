import { IMAGE_FADE_SELECTOR, IMAGE_LOADED_ATTRIBUTE } from "./config";

/**
 * Las imágenes con `data-fade` que aún no han llegado se ven como un esqueleto que late y, al
 * llegar, entran con un fundido (estilos en `_motion.scss`). Las que ya estaban (caché, o
 * cargadas antes que este script) se marcan sin animación. `load` no burbujea: se escucha en
 * captura, así que vale también para las que pintan después las islas de React.
 */
export function initImageFade(): () => void {
  document.querySelectorAll<HTMLImageElement>(IMAGE_FADE_SELECTOR).forEach((image) => {
    if (image.complete) image.setAttribute(IMAGE_LOADED_ATTRIBUTE, "");
  });

  const settle = (event: Event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || !image.matches(IMAGE_FADE_SELECTOR)) return;
    if (image.hasAttribute(IMAGE_LOADED_ATTRIBUTE)) return;
    image.setAttribute(IMAGE_LOADED_ATTRIBUTE, event.type === "load" ? "late" : "");
  };
  document.addEventListener("load", settle, true);
  document.addEventListener("error", settle, true);
  return () => {
    document.removeEventListener("load", settle, true);
    document.removeEventListener("error", settle, true);
  };
}
