interface Section {
  title: string;
  text: string;
}

interface Template {
  id: string;
  name: string;
  sections: Section[];
}

/**
 * Normas por bloques: añadir, quitar, mover y cargar una plantilla. Los nombres de los campos
 * (`rule_title_N`, `rule_text_N`) se renumeran en cada cambio: el servidor los junta en ese orden.
 */
class RulesEditorElement extends HTMLElement {
  private controller = new AbortController();

  connectedCallback() {
    this.controller = new AbortController();
    this.addEventListener("click", (event) => this.onClick(event), {
      signal: this.controller.signal,
    });
  }

  disconnectedCallback() {
    this.controller.abort();
  }

  private get list(): HTMLOListElement {
    return this.querySelector<HTMLOListElement>("[data-rules-list]")!;
  }

  private onClick(event: MouseEvent) {
    const target = event.target as Element;
    const item = target.closest<HTMLLIElement>("[data-rules-item]");
    if (target.closest("[data-rules-add]")) {
      const added = this.addSection({ title: "", text: "" });
      added.querySelector("input")?.focus();
    } else if (item && target.closest("[data-rules-remove]")) {
      item.remove();
      if (this.list.children.length === 0) this.addSection({ title: "", text: "" });
    } else if (item && target.closest("[data-rules-move]")) {
      const step = Number(target.closest<HTMLElement>("[data-rules-move]")!.dataset.rulesMove);
      const sibling = step < 0 ? item.previousElementSibling : item.nextElementSibling;
      if (sibling) sibling.insertAdjacentElement(step < 0 ? "beforebegin" : "afterend", item);
    } else if (target.closest("[data-rules-load]")) {
      this.loadTemplate();
    } else {
      return;
    }
    this.renumber();
  }

  private addSection({ title, text }: Section): HTMLLIElement {
    const model = this.list.querySelector<HTMLLIElement>("[data-rules-item]");
    const item =
      (model?.cloneNode(true) as HTMLLIElement | undefined) ?? document.createElement("li");
    const input = item.querySelector("input");
    const textarea = item.querySelector("textarea");
    if (input) input.value = title;
    if (textarea) {
      textarea.value = text;
      textarea.rows = Math.min(10, Math.max(3, text.split("\n").length + 1));
    }
    this.list.append(item);
    return item;
  }

  private loadTemplate() {
    const select = this.querySelector<HTMLSelectElement>("[data-rules-template]");
    const data = this.querySelector("[data-rules-templates]")?.textContent ?? "[]";
    const template = (JSON.parse(data) as Template[]).find((item) => item.id === select?.value);
    if (!template) return;
    const hasText = [
      ...this.list.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea"),
    ].some((field) => field.value.trim() !== "");
    if (hasText && !window.confirm(this.dataset.confirmLoad ?? "")) return;
    const sections = template.sections.length > 0 ? template.sections : [{ title: "", text: "" }];
    // Las de antes se quitan después: el primer bloque sirve de molde para las nuevas
    const previous = [...this.list.children];
    for (const section of sections) this.addSection(section);
    for (const item of previous) item.remove();
  }

  private renumber() {
    [...this.list.children].forEach((item, index) => {
      const number = item.querySelector("[data-rules-number]");
      if (number) number.textContent = String(index + 1);
      item.querySelector("input")?.setAttribute("name", `rule_title_${index}`);
      item.querySelector("textarea")?.setAttribute("name", `rule_text_${index}`);
    });
  }
}

if (!customElements.get("rules-editor")) customElements.define("rules-editor", RulesEditorElement);

export {};
