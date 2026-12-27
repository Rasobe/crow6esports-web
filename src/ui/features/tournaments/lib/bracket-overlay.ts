import { fitOverlay } from "./overlay-fit";

/** Escala el cuadro para que quepa entero en la fuente de OBS, sea del tamaño que sea. */
class BracketOverlayElement extends HTMLElement {
  private observer?: ResizeObserver;

  connectedCallback() {
    const content = this.querySelector<HTMLElement>(".bracket-overlay__content");
    if (!content) return;
    const fit = () => {
      // Se mide con las rondas en su ancho mínimo, para saber cuánto sobra
      content.style.removeProperty("--round-w");
      const rounds = [...content.querySelectorAll(".bracket-rounds__list")].map(
        (list) => list.children.length,
      );
      const result = fitOverlay(
        { width: this.clientWidth, height: this.clientHeight },
        { width: content.offsetWidth, height: content.offsetHeight },
        {
          count: Math.max(0, ...rounds),
          width: content.querySelector<HTMLElement>(".bracket-round")?.offsetWidth ?? 0,
        },
      );
      if (!result) return;
      const { x, y, scale, roundWidth } = result;
      if (roundWidth > 0) content.style.setProperty("--round-w", `${roundWidth}px`);
      content.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    };
    fit();
    // También al refrescar los resultados: puede cambiar lo que ocupa. En el siguiente fotograma,
    // porque `fit` cambia el tamaño de lo observado y el navegador lo daría como error
    this.observer = new ResizeObserver(() => requestAnimationFrame(fit));
    this.observer.observe(this);
    this.observer.observe(content);
  }

  disconnectedCallback() {
    this.observer?.disconnect();
  }
}

if (!customElements.get("bracket-overlay")) {
  customElements.define("bracket-overlay", BracketOverlayElement);
}
