import { winsNeeded, type BestOf } from "@/domain/brackets/series";
import { seriesScore, type GameScore } from "@/domain/tournaments/match-report";
import { fillSides, readPicked } from "./replay-file";
import { addPicked, seriesGoals, type PickedReplay } from "./replay-preview";

const reportForms = "[data-report]";
/** Las repeticiones elegidas en cada formulario. */
const picks = new WeakMap<HTMLFormElement, PickedReplay[]>();

const goalsOf = (row: HTMLElement) => [...row.querySelectorAll<HTMLInputElement>("input")];

/** Null si falta algún gol por poner. */
function gameOf(row: HTMLElement): GameScore | null {
  const [a, b] = goalsOf(row);
  return a!.value === "" || b!.value === "" ? null : { a: a!.valueAsNumber, b: b!.valueAsNumber };
}

/**
 * El marcador de la serie, según se escribe. Una partida que ya no hace falta desaparece, y así un
 * mejor de 7 no enseña siete filas de golpe.
 */
function paint(form: HTMLFormElement) {
  const wins = winsNeeded(Number(form.dataset.bestOf) as BestOf);
  const played: GameScore[] = [];
  let isMissing = false;
  form.querySelectorAll<HTMLElement>("[data-report-game]").forEach((row, index) => {
    const { scoreA, scoreB } = seriesScore(played);
    const isNeeded = Math.max(scoreA, scoreB) < wins && (index < wins || !isMissing);
    row.hidden = !isNeeded;
    const inputs = goalsOf(row);
    // Sin enviar lo que no se ve
    for (const input of inputs) {
      input.disabled = !isNeeded;
      input.required = isNeeded;
    }
    const game = isNeeded ? gameOf(row) : null;
    const isTie = game !== null && game.a === game.b;
    inputs[1]!.setCustomValidity(isTie ? form.dataset.tie! : "");
    inputs[0]!.toggleAttribute("data-winner", game !== null && game.a > game.b);
    inputs[1]!.toggleAttribute("data-winner", game !== null && game.b > game.a);
    if (game && !isTie) played.push(game);
    else isMissing = true;
  });
  const { scoreA, scoreB } = seriesScore(played);
  for (const [side, score, other] of [
    ["a", scoreA, scoreB],
    ["b", scoreB, scoreA],
  ] as const) {
    const box = form.querySelector(`[data-report-score="${side}"]`)!;
    box.textContent = String(score);
    box.toggleAttribute("data-winner", score > other);
  }
}

function note(form: HTMLFormElement, text: string, isWarning: boolean) {
  const box = form.querySelector<HTMLElement>("[data-report-added]")!;
  box.hidden = text === "";
  box.toggleAttribute("data-warning", isWarning);
  box.querySelector("[data-report-note]")!.textContent = text;
}

/** Al servidor solo va la cabecera de cada repetición, no los megas del fichero. */
function setFiles(input: HTMLInputElement, items: readonly PickedReplay[]) {
  const transfer = new DataTransfer();
  for (const { file, read } of items) if (read) transfer.items.add(new File([read.header], file));
  input.files = transfer.files;
}

function clearReplays(form: HTMLFormElement) {
  picks.delete(form);
  setFiles(form.querySelector<HTMLInputElement>("[data-report-replays]")!, []);
  form.querySelectorAll<HTMLElement>("[data-report-game]").forEach((row) => {
    for (const input of goalsOf(row)) input.value = "";
    row.querySelector<HTMLElement>("[data-report-players]")!.hidden = true;
  });
  note(form, "", false);
  paint(form);
}

/** Las repeticiones rellenan el marcador, cada una en su partida por la hora a la que se jugó. */
async function pickReplays(form: HTMLFormElement, input: HTMLInputElement) {
  const files = [...(input.files ?? [])];
  const current = picks.get(form) ?? [];
  if (files.length === 0) return setFiles(input, current);
  const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  submit.disabled = true;
  try {
    const bestOf = Number(form.dataset.bestOf);
    // De más ni se leen: podría ser la carpeta entera
    const read = files.length > bestOf ? [] : await Promise.all(files.map(readPicked));
    const items = addPicked(
      current,
      read.filter((item) => item.read),
    );
    if (files.length > bestOf || items.length > bestOf) {
      setFiles(input, current);
      return note(form, form.dataset.tooMany!, true);
    }
    if (items.length === 0) {
      setFiles(input, []);
      return note(form, form.dataset.unreadable!, true);
    }
    picks.set(form, items);
    setFiles(input, items);

    const rosters = JSON.parse(form.dataset.rosters!) as Record<"a" | "b", string[]>;
    const rows = form.querySelectorAll<HTMLElement>("[data-report-game]");
    let isKnown = true;
    items.forEach(({ read: replay }, index) => {
      const row = rows[index]!;
      const players = row.querySelector<HTMLElement>("[data-report-players]")!;
      players.hidden = false;
      fillSides(players, replay!.game);
      const goals = seriesGoals(replay!.game, rosters);
      isKnown &&= goals !== null;
      const [a, b] = goalsOf(row);
      a!.value = goals ? String(goals.a) : "";
      b!.value = goals ? String(goals.b) : "";
    });
    paint(form);
    const { length } = items;
    const added = length === 1 ? form.dataset.addedOne! : form.dataset.added!;
    if (!isKnown) note(form, form.dataset.unknown!, true);
    else if (read.some((item) => !item.read)) note(form, form.dataset.unreadable!, true);
    else note(form, added.replace("{n}", String(length)), false);
  } finally {
    submit.disabled = false;
  }
}

const formOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLFormElement>(reportForms) : null;

// Delegado en el documento: sigue funcionando al navegar y al refrescar la página en vivo
document.addEventListener("input", ({ target }) => {
  const form = formOf(target);
  if (form && (target as HTMLInputElement).type === "number") paint(form);
});
document.addEventListener("change", ({ target }) => {
  const form = formOf(target);
  if (!form || !(target instanceof HTMLInputElement)) return;
  if (target.matches("[data-report-replays]")) void pickReplays(form, target);
  else if (target.matches("[data-evidence]") && target.files?.[0]) {
    form.querySelector("[data-evidence-name]")!.textContent = target.files[0].name;
  }
});
document.addEventListener("click", ({ target }) => {
  const form = formOf(target);
  if (form && (target as Element).closest("[data-report-clear]")) clearReplays(form);
  // Al abrir la ventana, solo las partidas que hacen falta
  const opener = (target as Element).closest<HTMLElement>("[data-dialog-open]");
  const opened = opener && document.getElementById(opener.dataset.dialogOpen!);
  const inside = opened?.querySelector<HTMLFormElement>(reportForms);
  if (inside) paint(inside);
});
