import type { Locale } from "@/ui/i18n";

const SITE_TIME_ZONE = "Europe/Madrid";

/** El día partido en piezas para la tarjeta del horario: "sábado", "17", "abril". */
export function dayParts(locale: Locale, date: Date) {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: SITE_TIME_ZONE }).format(date);
  return {
    weekday: part({ weekday: "long" }),
    day: part({ day: "numeric" }),
    month: part({ month: "long" }),
  };
}
