import type { BroadcastSnapshot } from "@/application/tournaments/broadcast";
import type { TournamentPage } from "@/application/tournaments/tournaments";
import type { BestOf, SeriesSlot } from "@/domain/brackets/series";
import type { PublicEntry } from "@/domain/tournaments/entry";
import { isPlayable } from "@/domain/tournaments/match-check-in";
import { numberMatches } from "@/domain/tournaments/match-number";
import { forecastFor, type SeriesForecast } from "@/domain/tournaments/series-forecast";
import type { TournamentLogo } from "@/domain/tournaments/tournament-logo";
import { tournamentStandings } from "@/domain/tournaments/standings";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Locale, Translate } from "@/ui/i18n";
import { matchRoundTitle } from "./bracket-view";

export const SCENE_KINDS = ["starting", "brb", "next", "podium"] as const;
export type SceneKind = (typeof SCENE_KINDS)[number];

export const isSceneKind = (value: string | undefined): value is SceneKind =>
  SCENE_KINDS.some((kind) => kind === value);

export interface SceneTeam {
  name: string;
  tag: string | null;
  logoUrl: string | null;
}

export interface ScenePlayer {
  name: string;
  rank: string | null;
}

/** Un equipo de la serie que se anuncia, con lo que hace falta para comentarla. */
export interface SceneSide extends SceneTeam {
  /** Los titulares. */
  players: ScenePlayer[];
  wins: number;
  losses: number;
}

export interface SceneForecast {
  favourite: SeriesSlot;
  /** Probabilidad del favorito, de 50 a 99. */
  chance: number;
  winnerMaps: number;
  loserMaps: number;
  reason: string;
}

export interface SceneSeries {
  round: string;
  bestOf: BestOf;
  a: SceneSide;
  b: SceneSide;
  /** La de la IA; null si aún no la hay. */
  forecast: SceneForecast | null;
}

export interface ScenePodiumTeam extends SceneTeam {
  /** Los titulares; vacío en 1v1, donde el equipo ya es el jugador. */
  players: string[];
}

/** Un escalón del podio: lo comparten los que caen en la misma ronda (dos semifinalistas). */
export interface ScenePodiumStep {
  place: number;
  placeTo: number;
  teams: ScenePodiumTeam[];
}

export interface SceneView {
  kind: SceneKind;
  tournament: string;
  /** Null si el torneo no tiene logo. */
  logo: TournamentLogo | null;
  /** La serie que toca anunciar; null si no hay ninguna con sus dos equipos. */
  series: SceneSeries | null;
  /** De mejor a peor; vacío hasta que hay campeón. */
  podium: ScenePodiumStep[];
}

type SceneSource = Pick<TournamentPage, "tournament" | "entries" | "matches" | "podium">;

export interface SceneContext {
  t: Translate;
  locale: Locale;
  forecasts: readonly SeriesForecast[];
}

const sceneTeam = ({ name, tag, logoUrl }: PublicEntry): SceneTeam => ({ name, tag, logoUrl });

/**
 * La serie de "Siguiente partido": la que está en antena mientras siga abierta; si ya se cerró,
 * la primera por empezar. Así la escena se adelanta sola entre una serie y la siguiente.
 */
export function featuredMatch(
  matches: readonly TournamentMatch[],
  { state, liveGames }: BroadcastSnapshot,
): TournamentMatch | null {
  const onAir = matches.find((match) => match.id === state.matchId);
  if (onAir && isPlayable(onAir)) return onAir;
  const numbers = numberMatches(matches);
  const unstarted = matches.filter(
    (match) => isPlayable(match) && (liveGames.get(match.id)?.length ?? 0) === 0,
  );
  return (
    unstarted.toSorted((a, b) => (numbers.get(a.id) ?? 0) - (numbers.get(b.id) ?? 0))[0] ?? null
  );
}

function sceneForecast(
  forecast: SeriesForecast | null,
  match: TournamentMatch,
  locale: Locale,
): SceneForecast | null {
  if (!forecast) return null;
  return {
    favourite: forecast.winnerId === match.teamAId ? "a" : "b",
    chance: forecast.chance,
    winnerMaps: forecast.winnerMaps,
    loserMaps: forecast.loserMaps,
    reason: forecast.reason[locale],
  };
}

function seriesOf(
  { entries, matches }: SceneSource,
  broadcast: BroadcastSnapshot,
  { t, locale, forecasts }: SceneContext,
): SceneSeries | null {
  const match = featuredMatch(matches, broadcast);
  const a = entries.find((entry) => entry.id === match?.teamAId);
  const b = entries.find((entry) => entry.id === match?.teamBId);
  if (!match || !a || !b) return null;
  const standings = tournamentStandings(matches, [a.id, b.id]);
  const side = (entry: PublicEntry): SceneSide => {
    const record = standings.find(({ entryId }) => entryId === entry.id);
    return {
      ...sceneTeam(entry),
      players: entry.players
        .filter(({ isStarter }) => isStarter)
        .map(({ displayName, rank }) => ({ name: displayName, rank })),
      wins: record?.wins ?? 0,
      losses: record?.losses ?? 0,
    };
  };
  return {
    round: matchRoundTitle(match, matches, t),
    bestOf: match.bestOf,
    a: side(a),
    b: side(b),
    forecast: sceneForecast(forecastFor(forecasts, match), match, locale),
  };
}

function podiumSteps({ tournament, podium }: SceneSource): ScenePodiumStep[] {
  const steps = new Map<number, ScenePodiumStep>();
  for (const { place, placeTo, entry } of podium) {
    if (place === null) continue;
    const step = steps.get(place) ?? { place, placeTo: placeTo ?? place, teams: [] };
    const starters = entry.players.filter(({ isStarter }) => isStarter);
    step.teams.push({
      ...sceneTeam(entry),
      players: tournament.mode === "1v1" ? [] : starters.map(({ displayName }) => displayName),
    });
    steps.set(place, step);
  }
  return [...steps.values()];
}

export function sceneView(
  source: SceneSource,
  broadcast: BroadcastSnapshot,
  kind: SceneKind,
  context: SceneContext,
): SceneView {
  return {
    kind,
    tournament: source.tournament.name,
    logo: source.tournament.logo,
    series: seriesOf(source, broadcast, context),
    podium: podiumSteps(source),
  };
}

/** Lo que se lee en el escalón: "1" o, si lo comparten, "3–4". */
export const stepNumber = ({ place, placeTo }: ScenePodiumStep): string =>
  placeTo > place ? `${place}–${placeTo}` : String(place);

/** Sin logo, el tag; sin tag, las tres primeras letras. */
export const teamMonogram = ({ name, tag }: SceneTeam): string =>
  tag ?? name.slice(0, 3).toUpperCase();
