/**
 * Discord borra la foto antigua cuando alguien la cambia, así que un avatar guardado puede dejar
 * de existir. Las imágenes con `data-initial` que no cargan se cambian por la inicial del jugador
 * (`data-initial-class`: la clase con la que la página pinta esa inicial cuando no hay foto).
 */
const AVATAR_SELECTOR = "img[data-initial]";

function showInitial(image: HTMLImageElement): void {
  const initial = document.createElement("span");
  initial.className = image.dataset.initialClass ?? "";
  initial.setAttribute("aria-hidden", "true");
  initial.textContent = image.dataset.initial ?? "";
  image.replaceWith(initial);
}

/** Las que fallan antes que este script no avisan: ya están completas y sin tamaño. */
function replaceBrokenAvatars(): void {
  document.querySelectorAll<HTMLImageElement>(AVATAR_SELECTOR).forEach((image) => {
    if (image.complete && image.naturalWidth === 0) showInitial(image);
  });
}

export function initAvatarFallback(): void {
  // `error` no burbujea: se escucha en captura
  document.addEventListener(
    "error",
    (event) => {
      const image = event.target;
      if (image instanceof HTMLImageElement && image.matches(AVATAR_SELECTOR)) showInitial(image);
    },
    true,
  );
  // El panel no usa el router de Astro, así que allí no llega `astro:page-load`
  replaceBrokenAvatars();
  document.addEventListener("astro:page-load", replaceBrokenAvatars);
}
