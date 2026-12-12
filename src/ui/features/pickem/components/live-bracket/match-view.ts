import type { LiveBracket, LiveSeries } from "@/application/pickem/live-bracket";
import type { SeriesSide, SeriesSlot } from "@/domain/pickem/pickem-series";
import type { Locale, Translate } from "@/ui/i18n";

const ZONE = "Europe/Madrid";
// Palabras que casi todos los clubes comparten: no sirven para distinguirlos en las siglas
const GENERIC_WORDS = new Set(["team", "esports", "gaming", "clan"]);

export interface RoundRef {
  side: SeriesSide;
  round: number;
  isLast: boolean;
}

export function roundLabel({ side, round, isLast }: RoundRef, t: Translate): string {
  if (side === "final") return t("sides.final");
  // En el suizo la última ronda no es ninguna final
  if (isLast && side !== "swiss") return t(side === "upper" ? "upper_final" : "lower_final");
  return t("round", { n: round });
}

export function formatStart(locale: Locale, iso: string): string {
  // Siempre en hora peninsular: así coincide el HTML del servidor con el del navegador
  return new Intl.DateTimeFormat(locale, {
    timeZone: ZONE,
    weekday: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function statusLabel(series: LiveSeries, locale: Locale, t: Translate): string {
  if (series.status === "live") return t("series_live");
  if (series.status === "finished") return t("series_finished");
  return series.startsAt ? formatStart(locale, series.startsAt) : t("series_pending");
}

/** Siglas para cuando un equipo no tiene logo. */
export function teamInitials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const own = words.filter((word) => !GENERIC_WORDS.has(word.toLowerCase()));
  const used = own.length > 0 ? own : words;
  const initials = used.length === 1 ? used[0]!.slice(0, 3) : used.map((word) => word[0]).join("");
  return initials.slice(0, 3).toUpperCase();
}

/** El equipo que elige la IA, solo si juega esta serie: predijo el cuadro entero antes de empezar. */
export function aiPickInSeries(series: LiveSeries): string | null {
  const pick = series.ai?.winnerId;
  const { a, b } = series.slots;
  return pick && (pick === a.teamId || pick === b.teamId) ? pick : null;
}

export interface TeamResult {
  seriesId: string;
  round: RoundRef;
  opponentId: string | null;
  score: number;
  opponentScore: number;
  won: boolean;
}

/** Las series ya jugadas de un equipo en el evento, en el orden del cuadro. */
export function teamResults(bracket: LiveBracket, teamId: string): TeamResult[] {
  return bracket.sides.flatMap(({ side, rounds }) =>
    rounds.flatMap(({ round, isLast, series }) =>
      series.flatMap((item) => {
        if (item.status !== "finished") return [];
        const slot: SeriesSlot | null =
          item.slots.a.teamId === teamId ? "a" : item.slots.b.teamId === teamId ? "b" : null;
        if (!slot) return [];
        const mine = slot === "a" ? item.scoreA : item.scoreB;
        const theirs = slot === "a" ? item.scoreB : item.scoreA;
        return [
          {
            seriesId: item.id,
            round: { side, round, isLast },
            opponentId: item.slots[slot === "a" ? "b" : "a"].teamId,
            score: mine ?? 0,
            opponentScore: theirs ?? 0,
            won: item.winnerId === teamId,
          },
        ];
      }),
    ),
  );
}
