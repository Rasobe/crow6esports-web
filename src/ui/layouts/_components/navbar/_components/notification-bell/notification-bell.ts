import type { PlayerNotification } from "@/domain/players/notification";
import { showToast } from "@/ui/shared/components/toast/toast-region";
import { CHECK_NOTIFICATIONS } from "@/ui/shared/lib/check-notifications";
import { loadPlayerSession } from "@/ui/shared/lib/player-session-client";

const ENDPOINT = "/api/players/notifications";
/** Más de esto se enseña como "9+": el número exacto no cambia nada. */
const MAX_COUNT = 9;

const fill = (template: string, data: Record<string, unknown>) =>
  template.replace(/\{(\w+)\}/g, (_, name: string) => String(data[name] ?? ""));

/** "domingo, 17:00", siempre en hora de España. */
const matchTime = (locale: string, iso: string) =>
  new Date(iso).toLocaleString(locale, {
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Madrid",
  });

/** "17:05", también en hora de España. */
const shortTime = (locale: string, iso: string) =>
  new Date(iso).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Madrid",
  });

/** La campana de la cabecera. Los textos llegan traducidos en atributos. */
class NotificationBell extends HTMLElement {
  private trigger = this.querySelector<HTMLButtonElement>(".notification-bell__trigger")!;
  private panel = this.querySelector<HTMLElement>(".notification-bell__panel")!;
  private controller = new AbortController();
  private unread = 0;
  private isLoaded = false;

  async connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.trigger.addEventListener("click", () => void this.toggle(Boolean(this.panel.hidden)), {
      signal,
    });
    document.addEventListener(
      "click",
      (event) => {
        if (!this.contains(event.target as Node)) void this.toggle(false);
      },
      { signal },
    );
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape" || this.panel.hidden) return;
        void this.toggle(false);
        this.trigger.focus();
      },
      { signal },
    );

    const session = await loadPlayerSession();
    // Puede venir ya visible por la instantánea de la sesión (ver session-snapshot.ts)
    if (!session.signedIn) {
      this.hidden = true;
      return;
    }
    if (this.hidden) this.dataset.fade = "";
    this.hidden = false;
    this.setUnread(session.unreadNotifications);
    document.addEventListener(CHECK_NOTIFICATIONS, () => void this.check(), { signal });
  }

  disconnectedCallback() {
    this.controller.abort();
  }

  private setUnread(count: number) {
    this.unread = count;
    const badge = this.querySelector<HTMLElement>(".notification-bell__count")!;
    badge.hidden = count === 0;
    badge.textContent = count > MAX_COUNT ? `${MAX_COUNT}+` : String(count);
    this.trigger.setAttribute(
      "aria-label",
      count > 0 ? fill(this.dataset.ariaUnread ?? "", { count }) : (this.dataset.aria ?? ""),
    );
  }

  private async toggle(open: boolean) {
    this.panel.hidden = !open;
    this.trigger.setAttribute("aria-expanded", String(open));
    if (!open) return;
    if (!this.isLoaded) await this.load();
    else if (this.unread > 0) await this.markRead().catch(() => {});
  }

  private async load() {
    const error = this.querySelector<HTMLElement>(".notification-bell__error")!;
    error.hidden = true;
    try {
      this.render(await this.fetchList());
      if (this.unread > 0) await this.markRead();
    } catch {
      if (this.controller.signal.aborted) return;
      error.textContent = this.dataset.failed ?? "";
      error.hidden = false;
    }
  }

  private async fetchList(): Promise<PlayerNotification[]> {
    const response = await fetch(ENDPOINT, { signal: this.controller.signal });
    if (!response.ok) throw new Error(String(response.status));
    const { notifications } = (await response.json()) as { notifications: PlayerNotification[] };
    return notifications;
  }

  /** Con la página abierta: pone al día el contador y enseña flotando lo último que ha llegado. */
  private async check() {
    try {
      const notifications = await this.fetchList();
      const unread = notifications.filter(({ isRead }) => !isRead);
      const [latest] = unread;
      const hasNews = unread.length > this.unread;
      this.render(notifications);
      this.setUnread(unread.length);
      if (hasNews && latest) {
        showToast({ tone: "notice", message: this.textOf(latest), href: this.hrefOf(latest) });
      }
    } catch {
      // Se vuelve a mirar en el siguiente refresco de la página
    }
  }

  /** Si falla, el contador sigue y se intentará la próxima vez que se abra en otra página. */
  private async markRead() {
    const response = await fetch(ENDPOINT, { method: "POST", signal: this.controller.signal });
    if (response.ok) this.setUnread(0);
  }

  private render(notifications: PlayerNotification[]) {
    this.isLoaded = true;
    const list = this.querySelector("ol")!;
    this.querySelector<HTMLElement>(".notification-bell__empty")!.hidden = notifications.length > 0;
    list.replaceChildren(...notifications.map((notification) => this.item(notification)));
  }

  private hrefOf({ linkPath }: PlayerNotification): string | undefined {
    return linkPath ? `/${this.dataset.locale ?? "es"}${linkPath}` : undefined;
  }

  private textOf({ kind, data }: PlayerNotification): string {
    const kinds = JSON.parse(this.dataset.kinds ?? "{}") as Record<string, string>;
    const locale = this.dataset.locale ?? "es";
    return fill(kinds[data.isLastCall ? "result_last_call" : kind] ?? "", {
      ...data,
      starts: data.startsAt ? matchTime(locale, data.startsAt) : "",
      until: data.until ? shortTime(locale, data.until) : "",
    });
  }

  private item(notification: PlayerNotification): HTMLLIElement {
    const { createdAt, isRead } = notification;
    const href = this.hrefOf(notification);
    const locale = this.dataset.locale ?? "es";
    const item = document.createElement("li");
    item.className = "notification-bell__item";
    item.dataset.unread = String(!isRead);
    const body = document.createElement(href ? "a" : "p");
    body.className = "notification-bell__link";
    if (body instanceof HTMLAnchorElement && href) body.href = href;
    const text = document.createElement("span");
    text.textContent = this.textOf(notification);
    const time = document.createElement("time");
    time.className = "notification-bell__time";
    time.dateTime = createdAt;
    time.textContent = new Date(createdAt).toLocaleString(locale, {
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Madrid",
    });
    body.append(text, time);
    item.append(body);
    return item;
  }
}

if (!customElements.get("notification-bell")) {
  customElements.define("notification-bell", NotificationBell);
}
