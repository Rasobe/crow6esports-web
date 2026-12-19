import type { BroadcastSnapshot } from "@/application/tournaments/broadcast";
import type { TournamentPage } from "@/application/tournaments/tournaments";
import type { BestOf } from "@/domain/brackets/series";
import type { PublicEntry } from "@/domain/tournaments/entry";
import { isPlayable } from "@/domain/tournaments/match-check-in";
import { numberMatches } from "@/domain/tournaments/match-number";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Translate } from "@/ui/i18n";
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

export interface SceneSeries {
  round: string;
  bestOf: BestOf;
  a: SceneTeam;
  b: SceneTeam;
}

export interface ScenePlace {
  place: number;
  placeTo: number | null;
  team: SceneTeam;
}

export interface SceneView {
  kind: SceneKind;
  tournament: string;
  /** La serie que toca anunciar; null si no hay ninguna con sus dos equipos. */
  series: SceneSeries | null;
  podium: ScenePlace[];
}

type SceneSource = Pick<TournamentPage, "tournament" | "entries" | "matches" | "podium">;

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

function seriesOf(
  { entries, matches }: SceneSource,
  broadcast: BroadcastSnapshot,
  t: Translate,
): SceneSeries | null {
  const match = featuredMatch(matches, broadcast);
  const a = entries.find((entry) => entry.id === match?.teamAId);
  const b = entries.find((entry) => entry.id === match?.teamBId);
  if (!match || !a || !b) return null;
  return {
    round: matchRoundTitle(match, matches, t),
    bestOf: match.bestOf,
    a: sceneTeam(a),
    b: sceneTeam(b),
  };
}

export function sceneView(
  source: SceneSource,
  broadcast: BroadcastSnapshot,
  kind: SceneKind,
  t: Translate,
): SceneView {
  return {
    kind,
    tournament: source.tournament.name,
    series: seriesOf(source, broadcast, t),
    podium: source.podium.flatMap(({ place, placeTo, entry }) =>
      place === null ? [] : [{ place, placeTo, team: sceneTeam(entry) }],
    ),
  };
}

/** Sin logo, el tag; sin tag, las tres primeras letras. */
export const teamMonogram = ({ name, tag }: SceneTeam): string =>
  tag ?? name.slice(0, 3).toUpperCase();
