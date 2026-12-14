import type { ChatMessage } from "@/domain/tournaments/match-chat";

const POLL_MS = 5_000;
/** Dos mensajes a la vez pueden guardarse en desorden: se vuelve a mirar un poco hacia atrás. */
const OVERLAP = 20;

/** Pide los mensajes nuevos mientras se ve el chat. Los textos llegan traducidos en atributos. */
class MatchChatElement extends HTMLElement {
  private timer = 0;
  private controller = new AbortController();
  private seen = new Set<number>();
  private lastId = 0;
  private isLoading = false;

  connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.form?.addEventListener("submit", (event) => void this.send(event), { signal });
    this.closest("details")?.addEventListener("toggle", () => void this.load(), { signal });
    document.addEventListener("visibilitychange", () => void this.load(), { signal });
    this.timer = window.setInterval(() => void this.load(), POLL_MS);
    void this.load();
  }

  disconnectedCallback() {
    this.controller.abort();
    window.clearInterval(this.timer);
  }

  private get form() {
    return this.querySelector("form");
  }

  private get isWatched(): boolean {
    return !document.hidden && this.closest("details")?.open !== false;
  }

  private async load() {
    if (this.isLoading || !this.isWatched) return;
    this.isLoading = true;
    try {
      const query = new URLSearchParams({
        match: this.dataset.match ?? "",
        after: String(Math.max(0, this.lastId - OVERLAP)),
      });
      const response = await fetch(`${this.dataset.endpoint}?${query}`, {
        signal: this.controller.signal,
      });
      // Sin sesión o fuera del partido no va a cambiar por insistir
      if (response.status === 401 || response.status === 403) window.clearInterval(this.timer);
      if (!response.ok) return;
      const { messages } = (await response.json()) as { messages: ChatMessage[] };
      this.hidden = false;
      this.addMessages(messages.filter(({ id }) => !this.seen.has(id)));
    } catch {
      // Sin conexión o al salir de la página: se vuelve a intentar en la siguiente vuelta
    } finally {
      this.isLoading = false;
    }
  }

  private addMessages(messages: ChatMessage[]) {
    const list = this.querySelector("ol");
    if (!list || messages.length === 0) return;
    // Quien ha subido a leer algo no quiere que le muevan la lista
    const isAtEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    for (const message of messages) {
      this.seen.add(message.id);
      this.lastId = Math.max(this.lastId, message.id);
      list.append(this.render(message));
    }
    this.querySelector("[data-empty]")?.remove();
    if (isAtEnd) list.scrollTop = list.scrollHeight;
  }

  private render({ side, author, body, sentAt, isMine }: ChatMessage): HTMLLIElement {
    const item = document.createElement("li");
    item.className = "match-chat__message";
    item.dataset.side = side;
    item.dataset.mine = String(isMine);
    const head = document.createElement("p");
    head.className = "match-chat__author";
    const name = document.createElement("strong");
    name.textContent = author;
    const team = { a: this.dataset.teamA, b: this.dataset.teamB, admin: "Crow 6" }[side];
    const time = new Date(sentAt).toLocaleTimeString(document.documentElement.lang, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Madrid",
    });
    // En 1v1 el equipo es el propio jugador
    head.append(name, ` · ${team && team !== author ? `${team} · ` : ""}${time}`);
    const text = document.createElement("p");
    text.textContent = body;
    item.append(head, text);
    return item;
  }

  private async send(event: SubmitEvent) {
    event.preventDefault();
    const form = this.form;
    const button = form?.querySelector("button");
    const input = form?.querySelector("input");
    if (!form || !button || !input || button.disabled || !input.value.trim()) return;
    button.disabled = true;
    this.showError("");
    try {
      const response = await fetch(this.dataset.endpoint ?? "", {
        method: "POST",
        body: new URLSearchParams({ match: this.dataset.match ?? "", body: input.value }),
        signal: this.controller.signal,
      });
      if (response.ok) {
        input.value = "";
        await this.load();
      } else {
        this.showError(
          (response.status === 429 ? this.dataset.tooFast : this.dataset.failed) ?? "",
        );
      }
    } catch {
      this.showError(this.dataset.failed ?? "");
    } finally {
      button.disabled = false;
    }
  }

  private showError(text: string) {
    const error = this.querySelector("[role=alert]");
    if (error) error.textContent = text;
  }
}

if (!customElements.get("match-chat")) customElements.define("match-chat", MatchChatElement);
