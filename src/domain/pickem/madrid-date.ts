const MADRID = "Europe/Madrid";
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: MADRID });
const TIME = new Intl.DateTimeFormat("es-ES", {
  timeZone: MADRID,
  hour: "2-digit",
  minute: "2-digit",
});
const WEEKDAY = new Intl.DateTimeFormat("es-ES", {
  timeZone: MADRID,
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** El día en España (YYYY-MM-DD): la referencia de los avisos diarios. */
export const madridDay = (date: Date): string => DAY.format(date);

export const madridTime = (iso: string): string => TIME.format(new Date(iso));

/** "viernes, 29 de enero a las 18:00". */
export const madridDateTime = (iso: string): string =>
  `${WEEKDAY.format(new Date(iso))} a las ${madridTime(iso)}`;
