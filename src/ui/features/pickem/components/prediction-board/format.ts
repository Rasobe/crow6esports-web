import type { Locale } from "@/ui/i18n";

export const formatTime = (locale: Locale, iso: string) =>
  new Intl.DateTimeFormat(locale, {
    timeZone: "Europe/Madrid",
    weekday: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));

/** Marcador con el del ganador delante: "3-1". */
export const scoreText = (pick: { scoreA: number; scoreB: number }) =>
  `${Math.max(pick.scoreA, pick.scoreB)}-${Math.min(pick.scoreA, pick.scoreB)}`;
