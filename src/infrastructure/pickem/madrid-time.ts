const ZONE = "Europe/Madrid";
const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

const zoneParts = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function wallClock(instant: Date) {
  const parts = zoneParts.formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

const offsetMs = (instant: Date) => {
  const { year, month, day, hour, minute } = wallClock(instant);
  return Date.UTC(year, month - 1, day, hour, minute) - instant.getTime();
};

/**
 * Hora peninsular escrita en el panel (`<input type="datetime-local">`) a instante ISO.
 * Null si la fecha no existe, como un 31 de febrero.
 */
export function madridLocalToIso(local: string): string | null {
  const match = LOCAL_PATTERN.exec(local);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(naive);
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;

  // Dos pasadas: la primera estima el desfase y la segunda corrige si cruza un cambio de hora
  const guess = naive - offsetMs(new Date(naive));
  return new Date(naive - offsetMs(new Date(guess))).toISOString();
}

/** Instante ISO a hora peninsular, en el formato que espera `datetime-local`. */
export function isoToMadridLocal(iso: string): string {
  const { year, month, day, hour, minute } = wallClock(new Date(iso));
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`;
}
