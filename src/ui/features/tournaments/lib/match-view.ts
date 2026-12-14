import { slotSources, type SlotSource } from "@/domain/brackets/bracket-path";
import type { SeriesSlot } from "@/domain/brackets/series";
import type { PublicEntry } from "@/domain/tournaments/entry";
import { estimateStartTimes } from "@/domain/tournaments/match-schedule";
import { numberMatches } from "@/domain/tournaments/match-number";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Translate } from "@/ui/i18n";

/** Lo que necesita cualquier partido para pintarse, calculado una vez por página. */
export interface MatchContext {
  slug: string;
  isSolo: boolean;
  entries: ReadonlyMap<string, PublicEntry>;
  /** Las inscripciones de quien mira, para resaltar sus partidos. */
  mine: ReadonlySet<string>;
  numbers: ReadonlyMap<string, number>;
  sources: ReadonlyMap<string, SlotSource>;
  /** Hora aproximada de los que aún no la tienen. Vacío si el torneo no se está jugando. */
  estimates: ReadonlyMap<string, string>;
}

interface MatchesPage {
  tournament: Pick<Tournament, "slug" | "mode" | "status">;
  entries: readonly PublicEntry[];
  matches: readonly TournamentMatch[];
}

export const createMatchContext = (
  { tournament, entries, matches }: MatchesPage,
  mine: ReadonlySet<string> = new Set(),
): MatchContext => ({
  slug: tournament.slug,
  isSolo: tournament.mode === "1v1",
  entries: new Map(entries.map((entry) => [entry.id, entry])),
  mine,
  numbers: numberMatches(matches),
  sources: slotSources(matches),
  estimates: tournament.status === "live" ? estimateStartTimes(matches, new Date()) : new Map(),
});

/** La hora del partido o, si aún no la tiene, la aproximada ("aprox. sáb, 18:45"). */
export function startText(
  match: Pick<TournamentMatch, "id" | "startsAt">,
  { estimates }: Pick<MatchContext, "estimates">,
  format: (date: Date) => string,
  t: Translate,
): string | null {
  if (match.startsAt) return format(new Date(match.startsAt));
  const estimate = estimates.get(match.id);
  return estimate ? t("match.about", { time: format(new Date(estimate)) }) : null;
}

/** Suizo impar: una serie terminada sin rival es un descanso, no un partido. */
export const isBye = (match: TournamentMatch): boolean =>
  match.status === "finished" && !match.teamBId;

export interface SlotView {
  entry: PublicEntry | undefined;
  /** El equipo o, si aún no se sabe, de qué partido saldrá. */
  name: string;
  score: number | null;
  result: "won" | "lost" | undefined;
}

export function slotView(
  match: TournamentMatch,
  slot: SeriesSlot,
  { entries, sources, numbers }: MatchContext,
  t: Translate,
): SlotView {
  const id = slot === "a" ? match.teamAId : match.teamBId;
  const entry = id ? entries.get(id) : undefined;
  const source = sources.get(`${match.id}:${slot}`);
  const pending = source
    ? t(`match.${source.outcome}_of`, { n: numbers.get(source.seriesId)! })
    : t("tbd");
  const isDecided = match.status === "finished" && id !== null;
  return {
    entry,
    name: entry?.name ?? (isBye(match) ? t("bye") : pending),
    score: slot === "a" ? match.scoreA : match.scoreB,
    result: isDecided ? (id === match.winnerId ? "won" : "lost") : undefined,
  };
}
