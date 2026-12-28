import type { ChatMessage } from "@/domain/tournaments/match-chat";
import { isReplayFile } from "@/domain/tournaments/match-evidence";
import { showToast } from "@/ui/shared/components/toast/toast-region";
import "./evidence-upload";
import { splitLinks } from "./chat-links";

const POLL_MS = 5_000;
/** Dos mensajes a la vez pueden guardarse en desorden: se vuelve a mirar un poco hacia atrás. */
const OVERLAP = 20;

/** Pide los mensajes nuevos mientras se ve el chat. Los textos llegan traducidos en atributos. */
class MatchChatElement extends HTMLElement {
  private timer = 0;
  private controller = new AbortController();
  /** Lo pintado de cada mensaje, para cambiarlo si un admin lo oculta. */
  private seen = new Map<number, { item: HTMLLIElement; isHidden: boolean }>();
  private lastId = 0;
  private isLoading = false;
  private thumbTurn = 0;

  connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.form?.addEventListener("submit", (event) => void this.send(event), { signal });
    this.fileInput?.addEventListener("change", () => this.showChosen(), { signal });
    this.chosen?.querySelector("button")?.addEventListener("click", () => this.clearFile(), {
      signal,
    });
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

  private get fileInput() {
    return this.querySelector<HTMLInputElement>('input[type="file"]');
  }

  private get chosen() {
    return this.querySelector<HTMLElement>("[data-chosen]");
  }

  private showChosen() {
    const file = this.fileInput?.files?.[0];
    if (!this.chosen) return;
    this.chosen.hidden = !file;
    const name = this.chosen.querySelector("span")!;
    name.textContent = file?.name ?? "";
    name.title = name.textContent;
    void this.showThumb(file);
  }

  /** En un canvas: la política de seguridad de la web no deja usar una dirección `blob:`. */
  private async showThumb(file: File | undefined) {
    const canvas = this.chosen?.querySelector("canvas");
    if (!canvas) return;
    canvas.hidden = true;
    const turn = ++this.thumbTurn;
    if (!file?.type.startsWith("image/")) return;
    const image = await createImageBitmap(file).catch(() => null);
    // Sin poder leerla, o si entretanto se ha quitado o cambiado, basta con el nombre
    if (image && turn === this.thumbTurn) {
      const side = Math.min(image.width, image.height);
      const left = (image.width - side) / 2;
      const top = (image.height - side) / 2;
      const { width, height } = canvas;
      const brush = canvas.getContext("2d")!;
      brush.imageSmoothingQuality = "high";
      brush.drawImage(image, left, top, side, side, 0, 0, width, height);
      canvas.hidden = false;
    }
    image?.close();
  }

  private clearFile() {
    if (this.fileInput) this.fileInput.value = "";
    this.showChosen();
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
      this.updateHidden(messages);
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
      const item = this.render(message);
      this.seen.set(message.id, { item, isHidden: message.isHidden });
      this.lastId = Math.max(this.lastId, message.id);
      list.append(item);
    }
    this.querySelector("[data-empty]")?.remove();
    if (isAtEnd) list.scrollTop = list.scrollHeight;
  }

  /** Los ocultos llegan en cada vuelta: solo se vuelve a pintar el que ha cambiado. */
  private updateHidden(messages: ChatMessage[]) {
    for (const message of messages) {
      const shown = this.seen.get(message.id);
      if (!shown || shown.isHidden === message.isHidden) continue;
      const item = this.render(message);
      shown.item.replaceWith(item);
      this.seen.set(message.id, { item, isHidden: message.isHidden });
    }
  }

  private render(message: ChatMessage): HTMLLIElement {
    const { id, side, author, body, fileName, sentAt, isMine, isHidden, isMuted } = message;
    const item = document.createElement("li");
    item.className = "match-chat__message";
    item.dataset.side = side;
    item.dataset.mine = String(isMine);
    item.dataset.hidden = String(isHidden);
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
    const tags = [isHidden && this.dataset.hiddenTag, isMuted && this.dataset.mutedTag];
    for (const tag of tags) if (tag) head.append(" · ", this.tag(tag));
    const text = document.createElement("p");
    // El jugador lo recibe sin texto; el admin lo sigue leyendo
    if (isHidden && !body && !fileName) text.textContent = this.dataset.hiddenNote ?? "";
    else text.append(...this.withLinks(body));
    item.append(head);
    if (text.hasChildNodes()) item.append(text);
    if (fileName) item.append(this.fileLink(fileName));
    const canReport = this.dataset.reportEndpoint && !isMine && side !== "admin" && !isHidden;
    if (canReport) item.append(this.reportButton(id, author));
    if (this.dataset.moderateAction && side !== "admin") item.append(this.moderation(message));
    return item;
  }

  private withLinks(body: string): Node[] {
    return splitLinks(body).map(({ text, isLink }) =>
      isLink ? this.link(text, text) : document.createTextNode(text),
    );
  }

  private link(href: string, text: string): HTMLAnchorElement {
    const link = document.createElement("a");
    link.className = "match-chat__link";
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer nofollow";
    link.textContent = text;
    return link;
  }

  private fileLink(fileName: string): HTMLElement {
    const label = isReplayFile(fileName) ? this.dataset.fileReplay : this.dataset.fileImage;
    const line = document.createElement("p");
    line.append(this.link(`${this.dataset.fileBase}/${fileName}`, label ?? fileName));
    return line;
  }

  private tag(text: string): HTMLElement {
    const tag = document.createElement("em");
    tag.className = "match-chat__tag";
    tag.textContent = text;
    return tag;
  }

  private reportButton(id: number, author: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "match-chat__action";
    button.textContent = this.dataset.report ?? "";
    button.setAttribute("aria-label", (this.dataset.reportLabel ?? "").replace("{author}", author));
    button.addEventListener("click", () => void this.report(id, button), {
      signal: this.controller.signal,
    });
    return button;
  }

  private async report(id: number, button: HTMLButtonElement) {
    if (button.disabled) return;
    button.disabled = true;
    try {
      const response = await fetch(this.dataset.reportEndpoint ?? "", {
        method: "POST",
        body: new URLSearchParams({ message: String(id) }),
        signal: this.controller.signal,
      });
      if (response.ok) {
        const done = document.createElement("p");
        done.className = "match-chat__note";
        done.textContent = this.dataset.reported ?? "";
        button.replaceWith(done);
        return;
      }
      this.showError((response.status === 429 ? this.dataset.tooFast : this.dataset.failed) ?? "");
    } catch {
      this.showError(this.dataset.failed ?? "");
    }
    button.disabled = false;
  }

  /** Formularios normales del panel: la acción se apunta en el registro y la página vuelve aquí. */
  private moderation({ id, isHidden, isMuted }: ChatMessage): HTMLElement {
    const tools = document.createElement("div");
    tools.className = "match-chat__tools";
    const form = this.panelForm(id);
    form.append(
      this.submit(isHidden ? "show_message" : "hide_message", isHidden ? "show" : "hide"),
    );
    tools.append(form);
    if (isMuted) return tools;
    const mute = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = this.dataset.mute ?? "";
    const muteForm = this.panelForm(id);
    const reason = document.createElement("input");
    reason.type = "text";
    reason.name = "reason";
    reason.required = true;
    reason.minLength = Number(this.dataset.reasonMin);
    reason.maxLength = Number(this.dataset.reasonMax);
    reason.placeholder = this.dataset.muteReason ?? "";
    reason.setAttribute("aria-label", this.dataset.muteReason ?? "");
    reason.className = "match-chat__input";
    muteForm.append(reason, this.submit("mute_author", "muteConfirm"));
    mute.append(summary, muteForm);
    tools.append(mute);
    return tools;
  }

  private panelForm(messageId: number): HTMLFormElement {
    const form = document.createElement("form");
    form.method = "post";
    form.action = this.dataset.moderateAction ?? "";
    for (const [name, value] of [
      ["messageId", String(messageId)],
      ["matchId", this.dataset.match ?? ""],
    ]) {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = value;
      form.append(input);
    }
    return form;
  }

  private submit(intent: string, label: "show" | "hide" | "muteConfirm"): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "submit";
    button.name = "intent";
    button.value = intent;
    button.className = "match-chat__action";
    button.textContent = this.dataset[label] ?? "";
    return button;
  }

  private async send(event: SubmitEvent) {
    event.preventDefault();
    const form = this.form;
    const button = form?.querySelector<HTMLButtonElement>('[type="submit"]');
    const input = form?.querySelector<HTMLInputElement>('[name="body"]');
    const file = this.fileInput?.files?.[0];
    if (!form || !button || !input || button.disabled || (!input.value.trim() && !file)) return;
    button.disabled = true;
    this.showError("");
    try {
      const response = await fetch(this.dataset.endpoint ?? "", {
        method: "POST",
        body: this.message(input.value, file),
        signal: this.controller.signal,
      });
      if (response.ok) {
        input.value = "";
        this.clearFile();
        await this.load();
      } else {
        await this.explain(response);
      }
    } catch {
      this.showError(this.dataset.failed ?? "");
    } finally {
      button.disabled = false;
    }
  }

  private message(body: string, file: File | undefined): FormData {
    const form = new FormData();
    form.set("match", this.dataset.match ?? "");
    form.set("body", body);
    if (file) form.set("file", file);
    return form;
  }

  private async explain(response: Response) {
    const { error } = (await response.json().catch(() => ({}))) as { error?: string };
    if (error === "file_limit") {
      // Quitar el archivo deja mandar el texto, donde cabe un enlace
      this.clearFile();
      showToast({ tone: "error", message: this.dataset.fileLimit ?? "" });
      return;
    }
    this.showError(this.sendError(response.status, error));
  }

  private sendError(status: number, error: string | undefined): string {
    if (status === 429) return this.dataset.tooFast ?? "";
    // Vercel corta las peticiones demasiado grandes antes de que lleguen a la web
    if (status === 413 || error === "invalid_file") return this.dataset.invalidFile ?? "";
    return (error === "muted" ? this.dataset.muted : this.dataset.failed) ?? "";
  }

  private showError(text: string) {
    const error = this.querySelector("[role=alert]");
    if (error) error.textContent = text;
  }
}

if (!customElements.get("match-chat")) customElements.define("match-chat", MatchChatElement);
