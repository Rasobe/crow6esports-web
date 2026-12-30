import {
  readReplayHeader,
  REPLAY_PREFIX_BYTES,
  replayHeaderBytes,
} from "@/domain/tournaments/replay-header";
import { replayOutcome, type ReplayReply } from "./replay-outcome";

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

/** Solo la cabecera, unos 15 KB de los 2 MB: ahí están el marcador y los números de cada uno. */
async function headerOf(file: File): Promise<Blob | null> {
  const size = replayHeaderBytes(await bytesOf(file.slice(0, REPLAY_PREFIX_BYTES)));
  if (size === null) return null;
  const header = file.slice(0, size);
  return readReplayHeader(await bytesOf(header)) ? header : null;
}

async function send(form: HTMLFormElement, files: readonly File[]): Promise<string> {
  if (files.length > Number(form.dataset.max)) return "error=replays_many";
  const headers = await Promise.all(files.map(headerOf));
  const valid = headers.filter((header) => header !== null);
  if (valid.length === 0) return "error=replays_unreadable";
  const body = new FormData(form);
  body.delete("replay");
  for (const header of valid) body.append("replay", header, "game.replay");
  const response = await fetch(form.action, { method: "POST", body });
  const reply = (await response.json()) as ReplayReply & { error?: string };
  if (!response.ok) return `error=${reply.error ?? "failed"}`;
  const unreadable = reply.unreadable + headers.length - valid.length;
  return replayOutcome({ ...reply, unreadable });
}

const uploadForms = "[data-game-replays]";

async function upload(form: HTMLFormElement) {
  const input = form.querySelector<HTMLInputElement>('[type="file"]')!;
  const button = input.closest("label")!;
  if (!input.files?.length || button.hasAttribute("data-busy")) return;
  button.toggleAttribute("data-busy", true);
  const text = button.querySelector<HTMLElement>("[data-busy-label]")!;
  text.textContent = text.dataset.busyLabel!;
  const outcome = await send(form, [...input.files]).catch(() => "error=failed");
  window.location.replace(`${window.location.pathname}?${outcome}`);
}

// Delegado en el documento: sigue funcionando al navegar y al refrescar la página en vivo
document.addEventListener("change", ({ target }) => {
  const form = target instanceof HTMLInputElement ? target.form : null;
  if (form?.matches(uploadForms)) void upload(form);
});
document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.matches(uploadForms)) return;
  event.preventDefault();
  void upload(form);
});
// Lo que se haya elegido antes de cargar este script
document.querySelectorAll<HTMLFormElement>(uploadForms).forEach((form) => void upload(form));
