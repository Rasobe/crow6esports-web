import { toastDuration } from "./toast-duration";

export type ToastTone = "success" | "error";

export interface ToastContent {
  tone: ToastTone;
  message: string;
}

/** Lo que los formularios añaden a la dirección para contar cómo ha ido la acción. */
const OUTCOME_PARAMS = ["saved", "created", "done", "deleted", "joined", "recalculated", "error"];

/** El aviso no debe volver a salir al recargar: puede que ya no sea verdad. */
function forgetOutcome() {
  const url = new URL(window.location.href);
  const present = OUTCOME_PARAMS.filter((name) => url.searchParams.has(name));
  if (present.length === 0) return;
  for (const name of present) url.searchParams.delete(name);
  window.history.replaceState(window.history.state, "", url);
}

/**
 * Los avisos flotantes: recoge los que trae la página y enseña los que pide el código. Los de
 * éxito se quitan solos; los errores se quedan hasta que se cierran.
 */
class ToastRegionElement extends HTMLElement {
  private controller = new AbortController();

  connectedCallback() {
    const rendered = document.querySelectorAll<HTMLElement>("[data-toast]");
    if (rendered.length === 0) return;
    this.controller = new AbortController();
    for (const source of rendered) {
      const tone = source.dataset.toast === "error" ? "error" : "success";
      this.show({ tone, message: source.textContent.trim() });
      source.remove();
    }
    forgetOutcome();
    // Al navegar sin recargar, ClientRouter vuelve a poner la dirección completa al terminar
    document.addEventListener("astro:page-load", forgetOutcome, {
      once: true,
      signal: this.controller.signal,
    });
  }

  disconnectedCallback() {
    this.controller.abort();
  }

  show({ tone, message }: ToastContent) {
    const template = this.querySelector<HTMLTemplateElement>(`[data-toast-template="${tone}"]`);
    const toast = template?.content.firstElementChild?.cloneNode(true);
    if (!(toast instanceof HTMLElement)) return;
    this.dropRepeated(message);
    this.append(toast);
    // El texto va después de insertarlo: así lo anuncian los lectores de pantalla
    const text = toast.querySelector(".toast__text");
    if (text) text.textContent = message;
    toast.querySelector(".toast__close")?.addEventListener("click", () => toast.remove());
    if (tone === "success") this.removeWhenRead(toast, message);
  }

  /** Repetir la acción que falla no apila el mismo aviso. */
  private dropRepeated(message: string) {
    for (const text of this.querySelectorAll(".toast__text")) {
      if (text.textContent === message) text.closest(".toast")?.remove();
    }
  }

  /** Con el puntero o el foco encima, espera. */
  private removeWhenRead(toast: HTMLElement, message: string) {
    let timer = 0;
    const wait = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => toast.remove(), toastDuration(message));
    };
    const hold = () => window.clearTimeout(timer);
    toast.addEventListener("pointerenter", hold);
    toast.addEventListener("pointerleave", wait);
    toast.addEventListener("focusin", hold);
    toast.addEventListener("focusout", wait);
    wait();
  }
}

if (!customElements.get("toast-region")) {
  customElements.define("toast-region", ToastRegionElement);
}

/** Enseña un aviso flotante desde el código del navegador. */
export function showToast(content: ToastContent) {
  const region = document.querySelector("toast-region");
  if (region instanceof ToastRegionElement) region.show(content);
}
