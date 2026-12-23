/** Marca la sección que se está viendo y abre la que está plegada al ir a ella. */
class SectionNavElement extends HTMLElement {
  private controller = new AbortController();

  connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.addEventListener(
      "click",
      (event) => {
        const link = (event.target as Element).closest<HTMLAnchorElement>("a");
        if (link) this.open(link.hash);
      },
      { signal },
    );
    window.addEventListener("hashchange", () => this.open(location.hash), { signal });
    let isQueued = false;
    window.addEventListener(
      "scroll",
      () => {
        if (isQueued) return;
        isQueued = true;
        requestAnimationFrame(() => {
          isQueued = false;
          this.mark();
        });
      },
      { signal, passive: true },
    );
    this.open(location.hash);
    this.mark();
  }

  disconnectedCallback() {
    this.controller.abort();
  }

  private open(hash: string) {
    const target = hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
    if (target instanceof HTMLDetailsElement) target.open = true;
  }

  private mark() {
    const links = [...this.querySelectorAll("a")];
    const limit = window.innerHeight / 3;
    const isAtEnd = window.innerHeight + window.scrollY >= document.body.scrollHeight - 2;
    const seen = links.filter((link) => {
      const target = document.getElementById(link.hash.slice(1));
      return target && target.getBoundingClientRect().top <= limit;
    });
    const current = isAtEnd && window.scrollY > 0 ? links.at(-1) : (seen.at(-1) ?? links[0]);
    if (!current || current.hasAttribute("aria-current")) return;
    for (const link of links) link.removeAttribute("aria-current");
    current.setAttribute("aria-current", "true");
    // Solo la barra: scrollIntoView movería también la página
    const nav = current.parentElement;
    nav?.scrollTo({ left: current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2 });
  }
}

if (!customElements.get("section-nav")) customElements.define("section-nav", SectionNavElement);
