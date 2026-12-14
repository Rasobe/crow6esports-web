/** Escala el cuadro para que quepa entero en la fuente de OBS, sea del tamaño que sea. */
class BracketOverlayElement extends HTMLElement {
  private observer?: ResizeObserver;

  connectedCallback() {
    const content = this.querySelector<HTMLElement>("[data-live-region]");
    if (!content) return;
    const fit = () => {
      const { offsetWidth: width, offsetHeight: height } = content;
      if (!width || !height) return;
      const scale = Math.min(this.clientWidth / width, this.clientHeight / height);
      const x = (this.clientWidth - width * scale) / 2;
      const y = (this.clientHeight - height * scale) / 2;
      content.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    };
    // También al refrescar los resultados: puede cambiar lo que ocupa
    this.observer = new ResizeObserver(fit);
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
