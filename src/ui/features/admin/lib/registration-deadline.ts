import { REGISTRATION_CLOSE_HOURS } from "@/domain/tournaments/tournament";

/**
 * La fecha límite sigue a la de inicio: al crear un torneo se rellena sola con el margen por
 * defecto, y al mover la fecha de uno que ya existe se conserva el margen que tenía. Si se escribe
 * a mano, ese margen es el nuevo. Sin fecha límite en un torneo que ya existe, no se inventa una.
 */
const HOUR_MS = 60 * 60 * 1000;

// Las dos horas son del mismo reloj: se restan como si fueran UTC
const toMs = (local: string) => Date.parse(`${local}:00Z`);
const toLocal = (ms: number) => new Date(ms).toISOString().slice(0, 16);

function nowLocal(): number {
  const now = new Date();
  return now.getTime() - now.getTimezoneOffset() * 60_000;
}

function fieldsOf(form: HTMLFormElement | null) {
  const starts = form?.elements.namedItem("startsAt");
  const closes = form?.elements.namedItem("registrationClosesAt");
  return starts instanceof HTMLInputElement && closes instanceof HTMLInputElement
    ? { starts, closes }
    : null;
}

function rememberMargin({ starts, closes }: NonNullable<ReturnType<typeof fieldsOf>>) {
  if (starts.value && closes.value) {
    closes.dataset.marginMs = String(toMs(starts.value) - toMs(closes.value));
  } else if (closes.dataset.autofill === "true") {
    closes.dataset.marginMs = String(REGISTRATION_CLOSE_HOURS * HOUR_MS);
  } else {
    delete closes.dataset.marginMs;
  }
}

function setUp() {
  for (const closes of document.querySelectorAll<HTMLInputElement>(
    'input[name="registrationClosesAt"]',
  )) {
    const fields = fieldsOf(closes.form);
    if (fields) rememberMargin(fields);
  }
}

document.addEventListener("change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const fields = fieldsOf(input.form);
  if (!fields) return;
  if (input === fields.closes) rememberMargin(fields);
  const margin = fields.closes.dataset.marginMs;
  if (input !== fields.starts || !input.value || margin === undefined) return;
  const start = toMs(input.value);
  const close = start - Number(margin);
  // Con menos margen del pedido, la inscripción nacería cerrada: se cierra al empezar
  fields.closes.value = toLocal(close > nowLocal() ? close : start);
});
document.addEventListener("astro:page-load", setUp);
setUp();
