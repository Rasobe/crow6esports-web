import en from "./locales/en.json";
import es from "./locales/es.json";

export const LOCALES = ["es", "en"] as const;
export const DEFAULT_LOCALE = "es";

export type Locale = (typeof LOCALES)[number];
export type TranslationParams = Record<string, string | number>;
export type Messages = { [key: string]: string | Messages };
export type Translate = (key: string, params?: TranslationParams) => string;

const MESSAGES: Record<Locale, unknown> = { es, en };

export function isLocale(value: string | undefined): value is Locale {
  return LOCALES.includes(value as Locale);
}

/** Sin cabecera (buscadores, bots) se usa el idioma por defecto; con ella, español o inglés. */
export function detectLocale(acceptLanguage: string | null): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;
  return acceptLanguage.toLowerCase().startsWith("es") ? "es" : "en";
}

function lookup(messages: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (node, segment) => (node as Record<string, unknown> | undefined)?.[segment],
      messages,
    );
}

function interpolate(message: string, params?: TranslationParams): string {
  if (!params) return message;
  return message.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

export function createMessageTranslator(messages: unknown, namespace?: string): Translate {
  return (key, params) => {
    const path = namespace ? `${namespace}.${key}` : key;
    const value = lookup(messages, path);
    return interpolate(typeof value === "string" ? value : path, params);
  };
}

export function createTranslator(locale: Locale, namespace?: string): Translate {
  return createMessageTranslator(MESSAGES[locale], namespace);
}

/** Serializable slice of the messages, meant to be passed as a prop to client islands. */
export function getMessages(locale: Locale, namespace: string): Messages {
  return lookup(MESSAGES[locale], namespace) as Messages;
}

export function localizePath(locale: Locale, path: string): string {
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

export function stripLocale(pathname: string): string {
  const stripped = pathname
    .replace(new RegExp(`^/(${LOCALES.join("|")})(?=/|$)`), "")
    .replace(/\/+$/, "");
  return stripped === "" ? "/" : stripped;
}

export function formatCurrency(locale: Locale, amount: number, currency: string): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

const SITE_TIME_ZONE = "Europe/Madrid";

/** Fecha larga en el idioma de la página ("31 de diciembre de 2026"), en la hora del club. */
export function formatShortDate(locale: Locale, date: Date): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: SITE_TIME_ZONE,
  }).format(date);
}

/** Día y hora con la zona ("dom, 20 dic, 18:00 CET"): quien juega puede estar en otro país. */
export function formatDateTime(locale: Locale, date: Date): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: SITE_TIME_ZONE,
    timeZoneName: "short",
  }).format(date);
}

/** "18:05", en hora peninsular. */
export function formatTime(locale: Locale, date: Date): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: SITE_TIME_ZONE,
  }).format(date);
}

/** Día de la semana y hora ("sáb, 17:00"), para listas donde la fecha ya se conoce. */
export function formatWeekdayTime(locale: Locale, date: Date): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: SITE_TIME_ZONE,
  }).format(date);
}

export function formatDate(locale: Locale, date: Date): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: SITE_TIME_ZONE }).format(
    date,
  );
}

/** Fecha con año y hora ("27 dic 2026, 18:00"), para listas que mezclan años. */
export function formatDayAndTime(locale: Locale, date: Date): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: SITE_TIME_ZONE,
  }).format(date);
}

/** De un día a otro, sin repetir lo que comparten; las fechas llegan sin hora ("2026-12-23"). */
export function formatDayRange(locale: Locale, from: string, to: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).formatRange(
    new Date(`${from}T00:00:00Z`),
    new Date(`${to}T00:00:00Z`),
  );
}

/** "Ana, Leo o Eva". */
export const formatAlternatives = (locale: Locale, items: readonly string[]): string =>
  new Intl.ListFormat(locale, { type: "disjunction" }).format(items);

/** "domingo, 18 de abril", en la hora del club. */
export function formatLongDay(locale: Locale, date: Date): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: SITE_TIME_ZONE,
  }).format(date);
}

/** De un día a otro sin año ("17–18 de abril"), en la hora del club. */
export function formatLongDayRange(locale: Locale, from: Date, to: Date): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    timeZone: SITE_TIME_ZONE,
  }).formatRange(from, to);
}
