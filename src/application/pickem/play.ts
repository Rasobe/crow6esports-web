import type { EventStatus, PickemTeam } from "@/domain/pickem/pickem-event";
import { swissSeries, type PickemSeries } from "@/domain/pickem/pickem-series";
import { swissPoolRecords, type SwissPoolRecord } from "@/domain/brackets/swiss";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import {
  rankLeaderboard,
  validatePrediction,
  type PlayerIdentity,
  type PlayerPick,
  type PlayerProfile,
  type PredictionError,
  type RankedEntry,
} from "@/domain/pickem/player";
import type {
  LeaderboardReader,
  PlayerAccountRemover,
  PlayerRepository,
} from "@/domain/pickem/player.repository";
import type { SeriesPick } from "@/domain/pickem/scoring";
import { playerOfTheDay, type DayWinner } from "@/domain/pickem/announcements";
import { aggregateCommunity, type CommunitySeries } from "@/domain/pickem/community";
import { teamProfile, type TeamProfile } from "@/domain/pickem/team-profile";
import { parseDisplayName } from "@/domain/players/display-name";
import { discordAvatarSrc } from "@/domain/players/public-player";
import { findPublicEvent } from "./live-bracket";

export type PlayerState =
  | { kind: "guest" }
  | { kind: "needs_terms"; player: PlayerIdentity }
  | { kind: "ready"; profile: PlayerProfile };

export type PlayTeam = Pick<PickemTeam, "id" | "name" | "region" | "seed" | "logoUrl"> &
  TeamProfile;

export type PlaySeries = Pick<
  PickemSeries,
  "id" | "side" | "round" | "bestOf" | "startsAt" | "status" | "scoreA" | "scoreB" | "winnerId"
> & {
  teamAId: string;
  teamBId: string;
  /** Solo en el suizo: el balance con el que llegan los equipos a la serie. */
  record: SwissPoolRecord | null;
};

export interface PlayView {
  event: { id: string; slug: string; name: string; status: EventStatus };
  teams: Record<string, PlayTeam>;
  /** Solo las series con los dos equipos ya decididos: las únicas que se pueden predecir. */
  series: PlaySeries[];
  picks: PlayerPick[];
  /** Votos agregados de las series ya cerradas. */
  community: Record<string, CommunitySeries>;
  /** Predicción de la IA por serie. */
  aiPicks: Record<string, SeriesPick>;
  leaderboard: RankedEntry[];
  /** Quien más sumó en las series jugadas hoy. */
  dayWinner: DayWinner | null;
}

/** Quién está mirando: sin sesión, con sesión pero sin aceptar las bases, o listo para jugar. */
export async function getPlayerState(
  player: PlayerIdentity | null,
  repository: PlayerRepository | null,
): Promise<PlayerState> {
  if (!player || !repository) return { kind: "guest" };
  const profile = await repository.getProfile();
  return profile ? { kind: "ready", profile } : { kind: "needs_terms", player };
}

export async function getPlayView(
  pickem: PickemRepository,
  leaderboard: LeaderboardReader,
  player: PlayerRepository | null,
  /** Sin slug, el evento destacado. */
  slug?: string,
  now: Date = new Date(),
): Promise<PlayView | null> {
  const event = await findPublicEvent(pickem, slug);
  if (!event) return null;

  const [teams, series, entries, picks, communityPicks, aiPredictions, scored] = await Promise.all([
    pickem.listTeams(event.id),
    pickem.listSeries(event.id),
    leaderboard.leaderboard(event.id),
    player ? player.listPicks(event.id) : Promise.resolve([]),
    pickem.listEventUserPicks(event.id),
    pickem.listAiPredictions(event.id),
    pickem.listEventScoredPicks(event.id),
  ]);

  const playable = series.filter(
    (item): item is PickemSeries & { teamAId: string; teamBId: string } =>
      item.teamAId !== null && item.teamBId !== null,
  );
  const swissRecords = swissPoolRecords(swissSeries(series));
  return {
    event: { id: event.id, slug: event.slug, name: event.name, status: event.status },
    teams: Object.fromEntries(
      teams.map((team) => [
        team.id,
        {
          id: team.id,
          name: team.name,
          region: team.region,
          seed: team.seed,
          logoUrl: team.logoUrl,
          ...teamProfile(team),
        },
      ]),
    ),
    series: playable.map(
      ({
        id,
        side,
        round,
        bestOf,
        startsAt,
        status,
        scoreA,
        scoreB,
        winnerId,
        teamAId,
        teamBId,
      }) => ({
        id,
        side,
        round,
        bestOf,
        startsAt,
        status,
        scoreA,
        scoreB,
        winnerId,
        teamAId,
        teamBId,
        record: swissRecords.get(id) ?? null,
      }),
    ),
    picks,
    community: aggregateCommunity(series, communityPicks, now),
    aiPicks: Object.fromEntries(
      aiPredictions.map(({ seriesId, winnerId, scoreA, scoreB }) => [
        seriesId,
        { seriesId, winnerId, scoreA, scoreB },
      ]),
    ),
    leaderboard: rankLeaderboard(entries),
    dayWinner: playerOfTheDay(series, scored, now),
  };
}

/** Crea la cuenta con el nombre que elige el jugador, si acepta las bases y tiene la edad. */
export async function acceptPickemTerms(
  repository: PlayerRepository,
  player: PlayerIdentity,
  form: { displayName: string; terms: boolean; age: boolean },
): Promise<{ ok: true } | { ok: false; error: "consent_required" | "invalid_name" }> {
  if (!form.terms || !form.age) return { ok: false, error: "consent_required" };
  const displayName = parseDisplayName(form.displayName);
  if (!displayName) return { ok: false, error: "invalid_name" };
  // La foto de Google no se guarda en el perfil, que es público: solo se enseñan las de Discord
  const avatarUrl = discordAvatarSrc(player.avatarUrl) ? player.avatarUrl : null;
  await repository.acceptTerms({ displayName, avatarUrl });
  return { ok: true };
}

export type PredictionResult =
  { ok: true } | { ok: false; error: PredictionError | "not_found" | "no_profile" };

/**
 * Guarda la predicción de una serie. Se valida aquí para dar un error claro, y la base de datos
 * vuelve a comprobarlo con RLS: el navegador nunca tiene la última palabra.
 */
export async function submitPrediction(
  pickem: PickemRepository,
  player: PlayerRepository,
  pick: SeriesPick,
  now: Date,
): Promise<PredictionResult> {
  const [series, profile] = await Promise.all([
    pickem.getSeries(pick.seriesId),
    player.getProfile(),
  ]);
  if (!series) return { ok: false, error: "not_found" };
  if (!profile) return { ok: false, error: "no_profile" };

  const error = validatePrediction(series, pick, now);
  if (error) return { ok: false, error };

  const saved = await player.savePick(pick);
  return saved === "saved" ? { ok: true } : { ok: false, error: "locked" };
}

export const deletePlayerAccount = (remover: PlayerAccountRemover, userId: string) =>
  remover.deleteAccount(userId);
