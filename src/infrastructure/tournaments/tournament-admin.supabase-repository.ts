import type { SupabaseClient } from "@supabase/supabase-js";
import type { BestOf, BracketFormat, SeriesSide, SeriesStatus } from "@/domain/brackets/series";
import { isRlRank, type Playlist } from "@/domain/players/rl-profile";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import { isRegistrationError, type EntryStatus } from "@/domain/tournaments/registration";
import type { GameScore, MatchReport } from "@/domain/tournaments/match-report";
import type { MatchRoom } from "@/domain/tournaments/match-room";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import {
  COURTESY_MINUTES,
  type ApprovalMode,
  type NewTournament,
  type Tournament,
  type TournamentFormat,
  type TournamentStatus,
} from "@/domain/tournaments/tournament";
import { teamLogoPath } from "@/infrastructure/teams/team.supabase-repository";
import { toTournamentLogo, type TournamentLogoRow } from "./tournament-logo.supabase-store";

const TOURNAMENTS = "tournaments";
const ENTRIES = "tournament_entries";
const MATCHES = "tournament_matches";
const ROOMS = "tournament_rooms";
const REPORTS = "tournament_reports";
const UNIQUE_VIOLATION = "23505";
/** Los ids van en la URL de la consulta: en lotes para no pasarse de largo. */
const ID_BATCH = 100;

export interface TournamentRow extends TournamentLogoRow {
  id: string;
  slug: string;
  name: string;
  mode: string;
  format: string;
  capacity: number;
  is_private: boolean;
  approval: string;
  status: string;
  starts_at: string;
  /** Falta si no está su migración. */
  registration_closes_at?: string | null;
  /** Falta si no está su migración. */
  second_day_starts_at?: string | null;
  rules: string;
  stream_url: string | null;
  /** Falta si no está su migración. */
  courtesy_minutes?: number;
  best_of_upper: number;
  best_of_lower: number;
  best_of_final: number;
  best_of_swiss: number;
  grand_final_reset: boolean;
  swiss_groups: number | null;
  swiss_wins: number | null;
  swiss_losses: number | null;
  playoff_format: string | null;
  /** Falta si no está su migración. */
  max_rank?: string | null;
  /** Faltan si no está su migración. */
  finished_at?: string | null;
  data_purged_at?: string | null;
}

// Los valores posibles los garantizan las restricciones de la tabla
export const toTournament = (row: TournamentRow): Tournament => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  mode: row.mode as Playlist,
  format: row.format as TournamentFormat,
  capacity: row.capacity,
  isPrivate: row.is_private,
  approval: row.approval as ApprovalMode,
  status: row.status as TournamentStatus,
  startsAt: row.starts_at,
  registrationClosesAt: row.registration_closes_at ?? null,
  secondDayStartsAt: row.second_day_starts_at ?? null,
  rules: row.rules,
  streamUrl: row.stream_url,
  courtesyMinutes: row.courtesy_minutes ?? COURTESY_MINUTES.default,
  bestOf: {
    upper: row.best_of_upper as BestOf,
    lower: row.best_of_lower as BestOf,
    final: row.best_of_final as BestOf,
    swiss: row.best_of_swiss as BestOf,
  },
  grandFinalReset: row.grand_final_reset,
  swiss:
    row.format === "swiss"
      ? {
          groups: row.swiss_groups as 1 | 2,
          wins: row.swiss_wins!,
          losses: row.swiss_losses!,
          playoffFormat: row.playoff_format as BracketFormat,
        }
      : null,
  maxRank: row.max_rank && isRlRank(row.max_rank) ? row.max_rank : null,
  finishedAt: row.finished_at ?? null,
  dataPurgedAt: row.data_purged_at ?? null,
  logo: toTournamentLogo(row),
});

const toNewRow = (
  tournament: NewTournament,
): Omit<
  TournamentRow,
  "id" | "status" | "finished_at" | "data_purged_at" | keyof TournamentLogoRow
> => ({
  slug: tournament.slug,
  name: tournament.name,
  mode: tournament.mode,
  format: tournament.format,
  capacity: tournament.capacity,
  is_private: tournament.isPrivate,
  approval: tournament.approval,
  starts_at: tournament.startsAt,
  registration_closes_at: tournament.registrationClosesAt,
  second_day_starts_at: tournament.secondDayStartsAt,
  rules: tournament.rules,
  stream_url: tournament.streamUrl,
  courtesy_minutes: tournament.courtesyMinutes,
  best_of_upper: tournament.bestOf.upper,
  best_of_lower: tournament.bestOf.lower,
  best_of_final: tournament.bestOf.final,
  best_of_swiss: tournament.bestOf.swiss,
  grand_final_reset: tournament.grandFinalReset,
  swiss_groups: tournament.swiss?.groups ?? null,
  swiss_wins: tournament.swiss?.wins ?? null,
  swiss_losses: tournament.swiss?.losses ?? null,
  playoff_format: tournament.swiss?.playoffFormat ?? null,
  max_rank: tournament.maxRank,
});

export interface TournamentMatchRow {
  id: string;
  tournament_id: string;
  side: string;
  group_index: number;
  round: number;
  position: number;
  best_of: number;
  entry_a_id: string | null;
  entry_b_id: string | null;
  starts_at: string | null;
  score_a: number | null;
  score_b: number | null;
  winner_id: string | null;
  status: string;
  next_winner_match_id: string | null;
  next_winner_slot: "a" | "b" | null;
  next_loser_match_id: string | null;
  next_loser_slot: "a" | "b" | null;
  /** Solo se lee: lo escribe `save_tournament_ai_picks`. Falta si no está su migración. */
  ai_winner_id?: string | null;
  /** Solo se leen: los escribe `mark_tournament_match_ready`. */
  ready_a_at?: string | null;
  ready_b_at?: string | null;
  is_forfeit?: boolean;
  games?: GameScore[] | null;
}

const toSlot = (seriesId: string | null, slot: "a" | "b" | null) =>
  seriesId && slot ? { seriesId, slot } : null;

export const toMatch = (row: TournamentMatchRow): TournamentMatch => ({
  id: row.id,
  eventId: row.tournament_id,
  side: row.side as SeriesSide,
  groupIndex: row.group_index,
  round: row.round,
  position: row.position,
  bestOf: row.best_of as BestOf,
  teamAId: row.entry_a_id,
  teamBId: row.entry_b_id,
  startsAt: row.starts_at,
  scoreA: row.score_a,
  scoreB: row.score_b,
  winnerId: row.winner_id,
  status: row.status as SeriesStatus,
  winnerTo: toSlot(row.next_winner_match_id, row.next_winner_slot),
  loserTo: toSlot(row.next_loser_match_id, row.next_loser_slot),
  aiWinnerId: row.ai_winner_id ?? null,
  readyAAt: row.ready_a_at ?? null,
  readyBAt: row.ready_b_at ?? null,
  isForfeit: row.is_forfeit ?? false,
  games: row.games ?? null,
});

export const toMatchRow = (match: TournamentMatch): TournamentMatchRow => ({
  id: match.id,
  tournament_id: match.eventId,
  side: match.side,
  group_index: match.groupIndex,
  round: match.round,
  position: match.position,
  best_of: match.bestOf,
  entry_a_id: match.teamAId,
  entry_b_id: match.teamBId,
  starts_at: match.startsAt,
  score_a: match.scoreA,
  score_b: match.scoreB,
  winner_id: match.winnerId,
  status: match.status,
  next_winner_match_id: match.winnerTo?.seriesId ?? null,
  next_winner_slot: match.winnerTo?.slot ?? null,
  next_loser_match_id: match.loserTo?.seriesId ?? null,
  next_loser_slot: match.loserTo?.slot ?? null,
  is_forfeit: match.isForfeit,
});

interface EntryRow {
  id: string;
  name: string;
  tag: string | null;
  logo_file: string | null;
  status: string;
  seed: number | null;
  checked_in_at: string | null;
  /** Falta si no está su migración. */
  disqualified_at?: string | null;
  created_at: string;
  tournament_entry_players: {
    user_id: string;
    display_name: string;
    is_starter: boolean;
    position: number;
  }[];
}

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

const inBatches = (ids: readonly string[]): string[][] =>
  Array.from({ length: Math.ceil(ids.length / ID_BATCH) }, (_, index) =>
    ids.slice(index * ID_BATCH, (index + 1) * ID_BATCH),
  );

async function readPlayers(client: SupabaseClient, userIds: readonly string[], mode: Playlist) {
  const publicIds = new Map<string, string>();
  const ranks = new Map<string, string>();
  await Promise.all(
    inBatches(userIds).map(async (batch) => {
      const [profiles, declared] = await Promise.all([
        client.from("profiles").select("user_id, public_id").in("user_id", batch),
        client
          .from("profile_ranks")
          .select("user_id, rank")
          .eq("playlist", mode)
          .in("user_id", batch),
      ]);
      fail("read the player profiles", profiles.error);
      fail("read the player ranks", declared.error);
      for (const row of profiles.data ?? []) publicIds.set(row.user_id, row.public_id);
      for (const row of declared.data ?? []) ranks.set(row.user_id, row.rank);
    }),
  );
  return { publicIds, ranks };
}

interface ReportRow {
  match_id: string;
  slot: MatchReport["slot"];
  games: GameScore[];
  evidence_file: string | null;
  reported_at: string;
}

const toRoomRow = (match: Pick<TournamentMatch, "id" | "eventId">, room: MatchRoom) => ({
  match_id: match.id,
  tournament_id: match.eventId,
  ...room,
});

async function readRoom(client: SupabaseClient, matchId: string): Promise<MatchRoom | null> {
  const { data, error } = await client
    .from(ROOMS)
    .select("name, password")
    .eq("match_id", matchId)
    .maybeSingle();
  fail("read the match room", error);
  return data;
}

/**
 * Con la clave de servicio: para el panel, que ya ha comprobado que entra un admin, y para las
 * acciones de un partido, que comprueban antes de qué equipo es el jugador.
 */
export function createSupabaseTournamentAdminRepository(
  client: SupabaseClient,
): TournamentAdminRepository {
  return {
    async list() {
      const { data, error } = await client
        .from(TOURNAMENTS)
        .select("*")
        .order("starts_at", { ascending: false });
      fail("list the tournaments", error);
      return (data as TournamentRow[]).map(toTournament);
    },

    async findBySlug(slug) {
      const { data, error } = await client
        .from(TOURNAMENTS)
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      fail("read the tournament", error);
      return data ? toTournament(data as TournamentRow) : null;
    },

    async create(tournament) {
      const { data, error } = await client
        .from(TOURNAMENTS)
        .insert(toNewRow(tournament))
        .select("*")
        .single();
      if (error?.code === UNIQUE_VIOLATION) return null;
      fail("create the tournament", error);
      return toTournament(data as TournamentRow);
    },

    async updateSettings(tournamentId, settings) {
      const { error } = await client
        .from(TOURNAMENTS)
        .update({
          name: settings.name,
          capacity: settings.capacity,
          approval: settings.approval,
          starts_at: settings.startsAt,
          registration_closes_at: settings.registrationClosesAt,
          second_day_starts_at: settings.secondDayStartsAt,
          rules: settings.rules,
          stream_url: settings.streamUrl,
          courtesy_minutes: settings.courtesyMinutes,
          max_rank: settings.maxRank,
        })
        .eq("id", tournamentId);
      fail("update the tournament", error);
    },

    async updateStatus(tournamentId, status) {
      const { error } = await client.from(TOURNAMENTS).update({ status }).eq("id", tournamentId);
      fail("update the tournament status", error);
    },

    async updateLogo(tournamentId, files) {
      const { error } = await client
        .from(TOURNAMENTS)
        .update({
          logo_file: files?.logo ?? null,
          sponsor_name: files?.sponsor?.name ?? null,
          sponsor_logo_file: files?.sponsor?.logo ?? null,
          sponsored_logo_file: files?.sponsor?.composed ?? null,
        } satisfies TournamentLogoRow)
        .eq("id", tournamentId);
      fail("update the tournament logo", error);
    },

    async removeSponsor(tournamentId) {
      const { error } = await client
        .from(TOURNAMENTS)
        .update({
          sponsor_name: null,
          sponsor_logo_file: null,
          sponsored_logo_file: null,
        } satisfies TournamentLogoRow)
        .eq("id", tournamentId);
      fail("remove the tournament sponsor", error);
    },

    async remove(tournamentId) {
      const { error } = await client.from(TOURNAMENTS).delete().eq("id", tournamentId);
      fail("delete the tournament", error);
    },

    async listEntries({ id, mode }) {
      const { data, error } = await client
        .from(ENTRIES)
        .select("*, tournament_entry_players(user_id, display_name, is_starter, position)")
        .eq("tournament_id", id)
        .order("created_at");
      fail("list the tournament entries", error);
      const rows = data as EntryRow[];
      const userIds = rows.flatMap((row) =>
        row.tournament_entry_players.map((player) => player.user_id),
      );
      const { publicIds, ranks } = await readPlayers(client, [...new Set(userIds)], mode);
      return rows.map((row): TournamentEntry => ({
        id: row.id,
        name: row.name,
        tag: row.tag,
        logoUrl: row.logo_file ? teamLogoPath(row.logo_file) : null,
        status: row.status as EntryStatus,
        seed: row.seed,
        checkedInAt: row.checked_in_at,
        disqualifiedAt: row.disqualified_at ?? null,
        createdAt: row.created_at,
        players: row.tournament_entry_players
          .sort((a, b) => a.position - b.position)
          .map((player) => ({
            publicId: publicIds.get(player.user_id) ?? null,
            displayName: player.display_name,
            isStarter: player.is_starter,
            rank: ranks.get(player.user_id) ?? null,
          })),
      }));
    },

    async addTestEntries(tournamentId, names, checkedInAt) {
      const { error } = await client.from(ENTRIES).insert(
        names.map((name) => ({
          tournament_id: tournamentId,
          name,
          status: "accepted",
          checked_in_at: checkedInAt,
        })),
      );
      fail("add the test entries", error);
    },

    async reviewEntry(entryId, accept) {
      const { error } = await client.rpc("review_tournament_entry", {
        p_entry_id: entryId,
        p_accept: accept,
      });
      if (error && isRegistrationError(error.message)) return error.message;
      fail("review the tournament entry", error);
      return null;
    },

    async fillVacancies(tournamentId) {
      const { error } = await client.rpc("tournament_fill_vacancies", {
        p_tournament_id: tournamentId,
      });
      fail("fill the tournament vacancies", error);
    },

    async setCheckIn(entryId, checkedInAt) {
      const { error } = await client
        .from(ENTRIES)
        .update({ checked_in_at: checkedInAt })
        .eq("id", entryId);
      fail("update the check-in", error);
    },

    async setDisqualified(entryId, disqualifiedAt) {
      const { error } = await client
        .from(ENTRIES)
        .update({ disqualified_at: disqualifiedAt })
        .eq("id", entryId);
      fail("update the disqualification", error);
    },

    async saveSeeds(tournamentId, entryIds) {
      // Los seeds son únicos: se vacían antes para que ningún cambio choque con otro
      const cleared = await client
        .from(ENTRIES)
        .update({ seed: null })
        .eq("tournament_id", tournamentId)
        .not("seed", "is", null);
      fail("clear the seeds", cleared.error);
      const numbered = entryIds.map((id, index) => ({ id, seed: index + 1 }));
      for (let start = 0; start < numbered.length; start += 16) {
        await Promise.all(
          numbered.slice(start, start + 16).map(async ({ id, seed }) => {
            const { error } = await client
              .from(ENTRIES)
              .update({ seed })
              .eq("id", id)
              .eq("tournament_id", tournamentId);
            fail("save the seeds", error);
          }),
        );
      }
    },

    async listMatches(tournamentId) {
      const { data, error } = await client
        .from(MATCHES)
        .select("*")
        .eq("tournament_id", tournamentId)
        .order("group_index")
        .order("round")
        .order("position");
      fail("list the tournament matches", error);
      return (data as TournamentMatchRow[]).map(toMatch);
    },

    async addMatches(matches) {
      // Un solo insert: los punteros entre partidos se comprueban al final
      const { error } = await client.from(MATCHES).insert(matches.map(toMatchRow));
      fail("add the tournament matches", error);
    },

    async matchesRevision(tournamentId) {
      const { data, error } = await client
        .from(TOURNAMENTS)
        .select("matches_revision")
        .eq("id", tournamentId)
        .single();
      fail("read the matches revision", error);
      return (data as { matches_revision: number }).matches_revision;
    },

    async saveMatches(tournamentId, matches, revision) {
      const { data, error } = await client.rpc("save_tournament_matches", {
        p_tournament_id: tournamentId,
        p_revision: revision,
        p_matches: matches.map((match) => ({ ...toMatchRow(match), games: match.games })),
      });
      fail("save the tournament matches", error);
      return data as boolean;
    },

    async removeMatches(tournamentId) {
      const { error } = await client.from(MATCHES).delete().eq("tournament_id", tournamentId);
      fail("remove the tournament matches", error);
    },

    async saveAiPicks(tournamentId, picks) {
      const { data, error } = await client.rpc("save_tournament_ai_picks", {
        p_tournament_id: tournamentId,
        p_picks: Object.fromEntries(picks),
      });
      fail("save the AI prediction", error);
      return data as boolean;
    },

    async findOnAirMatch(tournamentId) {
      const { data, error } = await client
        .from("tournament_broadcasts")
        .select("match_id")
        .eq("tournament_id", tournamentId)
        .maybeSingle<{ match_id: string | null }>();
      fail("read the series on air", error);
      return data?.match_id ?? null;
    },

    async listStartedMatches(tournamentId) {
      const { data, error } = await client
        .from("tournament_live_games")
        .select("match_id")
        .eq("tournament_id", tournamentId)
        .neq("winners", "{}");
      fail("list the started matches", error);
      return new Set((data ?? []).map((row) => row.match_id as string));
    },

    async markReady(matchId, slot) {
      const { error } = await client.rpc("mark_tournament_match_ready", {
        p_match_id: matchId,
        p_slot: slot,
      });
      fail("mark the team as ready", error);
    },

    findRoom: (matchId) => readRoom(client, matchId),

    async addRoom(match, room) {
      const { error } = await client
        .from(ROOMS)
        .upsert(toRoomRow(match, room), { onConflict: "match_id", ignoreDuplicates: true });
      fail("add the match room", error);
      // Los dos equipos pueden entrar a la vez: vale la que se guardó primero
      return (await readRoom(client, match.id)) ?? room;
    },

    async replaceRoom(match, room) {
      const { error } = await client.from(ROOMS).upsert(toRoomRow(match, room));
      fail("replace the match room", error);
    },

    async listReports(tournamentId) {
      const { data, error } = await client
        .from(REPORTS)
        .select("match_id, slot, games, evidence_file, reported_at")
        .eq("tournament_id", tournamentId);
      fail("list the match reports", error);
      return (data as ReportRow[]).map((row) => ({
        matchId: row.match_id,
        slot: row.slot,
        games: row.games,
        evidenceFile: row.evidence_file,
        reportedAt: row.reported_at,
      }));
    },

    async saveReport(matchId, slot, games, evidenceFile) {
      const { data, error } = await client.rpc("save_tournament_report", {
        p_match_id: matchId,
        p_slot: slot,
        p_games: games,
        p_evidence_file: evidenceFile,
      });
      fail("save the match report", error);
      return data as boolean;
    },

    async listRooms(tournamentId) {
      const { data, error } = await client
        .from(ROOMS)
        .select("match_id, name, password")
        .eq("tournament_id", tournamentId);
      fail("list the match rooms", error);
      return new Map(
        (data as (MatchRoom & { match_id: string })[]).map(({ match_id, name, password }) => [
          match_id,
          { name, password },
        ]),
      );
    },
  };
}
