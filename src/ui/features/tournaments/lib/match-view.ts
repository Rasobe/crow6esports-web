import { slotSources, type SlotSource } from "@/domain/brackets/bracket-path";
import type { SeriesSlot } from "@/domain/brackets/series";
import type { PublicEntry } from "@/domain/tournaments/entry";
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
}

interface MatchesPage {
  tournament: Pick<Tournament, "slug" | "mode">;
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
});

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
