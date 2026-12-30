import { GAME_SIDES, type GamePlayer } from "@/domain/tournaments/received-game";
import {
  readReplayHeader,
  REPLAY_PREFIX_BYTES,
  replayHeaderBytes,
  type ReplayGame,
} from "@/domain/tournaments/replay-header";
import { showToast } from "@/ui/shared/components/toast/toast-region";
import { replayOutcome, type ReplayReply } from "./replay-outcome";
import { addPicked, hasSeriesPlayer, sidePlayers, type PickedReplay } from "./replay-preview";

const uploadForms = "[data-game-replays]";
/** Lo elegido en cada formulario, hasta que se envía. */
const picks = new WeakMap<HTMLFormElement, PickedReplay[]>();

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

/** Solo la cabecera, unos 15 KB de los 2 MB: ahí están el marcador y los números de cada uno. */
async function readPicked(file: File): Promise<PickedReplay> {
  const unreadable = { file: file.name, read: null };
  try {
    const size = replayHeaderBytes(await bytesOf(file.slice(0, REPLAY_PREFIX_BYTES)));
    if (size === null) return unreadable;
    const header = file.slice(0, size);
    const game = readReplayHeader(await bytesOf(header));
    return game ? { file: file.name, read: { header, game } } : unreadable;
  } catch {
    return unreadable;
  }
}

const PLAYER_STATS = ["goals", "assists", "saves", "score"] as const;

function playerRow(player: GamePlayer): HTMLTableRowElement {
  const row = document.createElement("tr");
  const name = document.createElement("th");
  name.scope = "row";
  name.textContent = player.name;
  const cells = PLAYER_STATS.map((stat) => {
    const cell = document.createElement("td");
    cell.textContent = String(player[stat]);
    return cell;
  });
  row.append(name, ...cells);
  return row;
}

const playedAt = (iso: string) =>
  new Date(iso).toLocaleString(document.documentElement.lang, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

function fillGame(card: HTMLElement, game: ReplayGame, names: readonly string[]) {
  if (game.startedAt) card.querySelector("[data-when]")!.textContent = playedAt(game.startedAt);
  for (const side of GAME_SIDES) {
    const box = card.querySelector<HTMLElement>(`[data-side="${side}"]`)!;
    box.toggleAttribute("data-winner", game.winner === side);
    box.querySelector("[data-goals]")!.textContent = String(game.goals[side]);
    box.querySelector("tbody")!.replaceChildren(...sidePlayers(game, side).map(playerRow));
  }
  card.querySelector<HTMLElement>("[data-strangers]")!.hidden = hasSeriesPlayer(game, names);
}

/** Una tarjeta por fichero, y el botón de enviar solo si hay algo que mandar. */
function render(form: HTMLFormElement) {
  const items = picks.get(form) ?? [];
  const names = JSON.parse(form.dataset.players ?? "[]") as string[];
  const templates = form.querySelectorAll<HTMLTemplateElement>("template");
  const [gameCard, brokenCard] = templates;
  const cards = items.map((item) => {
    const template = item.read ? gameCard : brokenCard;
    const card = template!.content.firstElementChild!.cloneNode(true) as HTMLElement;
    card.querySelector("[data-file]")!.textContent = item.file;
    if (item.read) fillGame(card, item.read.game, names);
    card.querySelector("[data-remove]")!.addEventListener("click", () => {
      picks.set(
        form,
        items.filter((other) => other !== item),
      );
      render(form);
      form.querySelector<HTMLElement>("[data-remove], [type='file']")?.focus();
    });
    return card;
  });
  form.querySelector("[data-preview-list]")!.replaceChildren(...cards);

  const readable = items.filter(({ read }) => read).length;
  // La página en vivo no se repinta mientras se está revisando
  form.toggleAttribute("data-editing", items.length > 0);
  form.querySelector<HTMLElement>("[data-preview]")!.hidden = items.length === 0;
  const send = form.querySelector<HTMLButtonElement>("[data-send]")!;
  send.hidden = readable === 0;
  send.textContent =
    readable === 1 ? send.dataset.one! : send.dataset.many!.replace("{n}", String(readable));
  const pick = form.querySelector<HTMLElement>("[data-pick-label]")!;
  pick.textContent = items.length > 0 ? pick.dataset.more! : pick.dataset.first!;
  const label = pick.closest("label")!;
  label.classList.toggle("btn--primary", readable === 0);
  label.classList.toggle("btn--outline", readable > 0);
}

/** Elegir ficheros solo los enseña: se envían al confirmarlos. */
async function pickFiles(form: HTMLFormElement, input: HTMLInputElement) {
  const files = [...(input.files ?? [])];
  // Así se puede volver a elegir uno que se ha quitado
  input.value = "";
  if (files.length === 0) return;
  const max = Number(form.dataset.max);
  // De más ni se leen: podría ser la carpeta entera
  const read = files.length > max ? [] : await Promise.all(files.map(readPicked));
  const next = addPicked(picks.get(form) ?? [], read);
  if (files.length > max || next.length > max) {
    showToast({ tone: "error", message: form.dataset.tooMany! });
    return;
  }
  picks.set(form, next);
  render(form);
}

async function send(form: HTMLFormElement, items: readonly PickedReplay[]): Promise<string> {
  const body = new FormData(form);
  body.delete("replay");
  for (const { read } of items) if (read) body.append("replay", read.header, "game.replay");
  const response = await fetch(form.action, { method: "POST", body });
  const reply = (await response.json()) as ReplayReply & { error?: string };
  return response.ok ? replayOutcome(reply) : `error=${reply.error ?? "failed"}`;
}

async function confirmReplays(form: HTMLFormElement) {
  const button = form.querySelector<HTMLButtonElement>("[data-send]")!;
  const items = (picks.get(form) ?? []).filter(({ read }) => read);
  if (items.length === 0 || form.hasAttribute("data-busy")) return;
  form.toggleAttribute("data-busy", true);
  button.disabled = true;
  button.textContent = button.dataset.sending!;
  try {
    const outcome = await send(form, items);
    window.location.replace(`${window.location.pathname}?${outcome}`);
  } catch {
    // Sin conexión no se pierde lo elegido: se puede volver a enviar
    showToast({ tone: "error", message: form.dataset.failed! });
    form.toggleAttribute("data-busy", false);
    button.disabled = false;
    render(form);
  }
}

// Delegado en el documento: sigue funcionando al navegar y al refrescar la página en vivo
document.addEventListener("change", ({ target }) => {
  if (!(target instanceof HTMLInputElement) || !target.form?.matches(uploadForms)) return;
  void pickFiles(target.form, target);
});
document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.matches(uploadForms)) return;
  event.preventDefault();
  void confirmReplays(form);
});
// Lo que se haya elegido antes de cargar este script
document.querySelectorAll<HTMLFormElement>(uploadForms).forEach((form) => {
  const input = form.querySelector<HTMLInputElement>('[type="file"]');
  if (input) void pickFiles(form, input);
});
