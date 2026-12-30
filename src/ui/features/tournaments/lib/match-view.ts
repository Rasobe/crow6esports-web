import { slotSources, type SlotSource } from "@/domain/brackets/bracket-path";
import type { SeriesSlot } from "@/domain/brackets/series";
import type { PublicEntry } from "@/domain/tournaments/entry";
import { estimateStartTimes } from "@/domain/tournaments/match-schedule";
import { numberMatches } from "@/domain/tournaments/match-number";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Translate } from "@/ui/i18n";
import { LIVE_COPY_REFRESH_MS } from "@/ui/routing/live-copy";
import { displayScore, type LiveGames } from "@/domain/tournaments/broadcast";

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
  /** Las partidas de las series a medias. */
  liveGames: ReadonlyMap<string, LiveGames>;
  /** A dónde lleva cada partido, si no es a su página; null lo deja sin enlace. */
  hrefOf?: (match: TournamentMatch) => string | null;
}

interface MatchesPage {
  tournament: Pick<Tournament, "slug" | "mode" | "status">;
  entries: readonly PublicEntry[];
  matches: readonly TournamentMatch[];
  liveGames?: ReadonlyMap<string, LiveGames>;
}

export const createMatchContext = (
  { tournament, entries, matches, liveGames = new Map() }: MatchesPage,
  mine: ReadonlySet<string> = new Set(),
): MatchContext => ({
  slug: tournament.slug,
  isSolo: tournament.mode === "1v1",
  entries: new Map(entries.map((entry) => [entry.id, entry])),
  mine,
  numbers: numberMatches(matches),
  sources: slotSources(matches),
  estimates: tournament.status === "live" ? estimateStartTimes(matches, new Date()) : new Map(),
  liveGames,
});

/** Se está jugando: lleva alguna partida y aún no se ha cerrado. */
export const isLiveMatch = (
  match: TournamentMatch,
  { liveGames }: Pick<MatchContext, "liveGames">,
) => match.status !== "finished" && (liveGames.get(match.id)?.length ?? 0) > 0;

/** Con series a medias, la página se refresca más a menudo. */
export const liveRefreshMs = (
  { liveGames }: Pick<MatchContext, "liveGames">,
  isShared: boolean,
): number | undefined => {
  if (liveGames.size === 0) return undefined;
  return isShared ? LIVE_COPY_REFRESH_MS : 10_000;
};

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

function scoreOf(match: TournamentMatch, slot: SeriesSlot, context: MatchContext): number | null {
  if (!isLiveMatch(match, context)) return slot === "a" ? match.scoreA : match.scoreB;
  const { scoreA, scoreB } = displayScore(match, context.liveGames.get(match.id) ?? []);
  return slot === "a" ? scoreA : scoreB;
}

export function slotView(
  match: TournamentMatch,
  slot: SeriesSlot,
  context: MatchContext,
  t: Translate,
): SlotView {
  const { entries, sources, numbers } = context;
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
    score: scoreOf(match, slot, context),
    result: isDecided ? (id === match.winnerId ? "won" : "lost") : undefined,
  };
}
