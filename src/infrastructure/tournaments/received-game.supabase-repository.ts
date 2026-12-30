import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SeriesSlot } from "@/domain/brackets/series";
import {
  gameIdentity,
  type GameSide,
  type ReceivedGame,
  type ReceivedGameStatus,
  type SubmittedGame,
} from "@/domain/tournaments/received-game";
import type {
  ReceivedGameRepository,
  ReplayOutcome,
  SubmitOutcome,
} from "@/domain/tournaments/received-game.repository";

const FEEDS = "tournament_game_feeds";
const GAMES = "tournament_games";
/** Falta la migración: la web sigue como siempre, sin partidas automáticas. */
const MISSING = new Set(["42P01", "42883", "PGRST202", "PGRST205"]);

interface PlayerRow {
  position: number;
  side: GameSide;
  name: string;
  account: string | null;
  score: number;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  demos: number;
  public_id: string | null;
}

interface GameRow {
  id: string;
  received_at: string;
  status: ReceivedGameStatus;
  on_air_match_id: string | null;
  blue_name: string;
  orange_name: string;
  blue_goals: number;
  orange_goals: number;
  winner: GameSide;
  is_overtime: boolean;
  played_at: string | null;
  uploaded_by_entry_id: string | null;
  match_id: string | null;
  game_number: number | null;
  blue_slot: SeriesSlot | null;
  players: PlayerRow[];
}

const toGame = (row: GameRow): ReceivedGame => ({
  id: row.id,
  receivedAt: row.received_at,
  status: row.status,
  onAirMatchId: row.on_air_match_id,
  teamNames: { blue: row.blue_name, orange: row.orange_name },
  goals: { blue: row.blue_goals, orange: row.orange_goals },
  winner: row.winner,
  isOvertime: row.is_overtime,
  playedAt: row.played_at,
  uploadedBy: row.uploaded_by_entry_id,
  placement:
    row.match_id && row.game_number && row.blue_slot
      ? { matchId: row.match_id, number: row.game_number, blueSlot: row.blue_slot }
      : null,
  players: row.players.map(({ public_id, ...player }) => ({ ...player, publicId: public_id })),
});

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

const gameParams = (tournamentId: string, game: SubmittedGame) => ({
  p_tournament_id: tournamentId,
  p_fingerprint: sha256(gameIdentity(game)),
  p_game: {
    blue_name: game.teamNames.blue,
    orange_name: game.teamNames.orange,
    blue_goals: game.goals.blue,
    orange_goals: game.goals.orange,
    winner: game.winner,
    is_overtime: game.isOvertime,
  },
  p_players: game.players,
});

/** Con la clave de servicio: quién puede hacerlo se comprueba antes. */
export function createSupabaseReceivedGameRepository(
  client: SupabaseClient,
): ReceivedGameRepository {
  return {
    async submit(tournamentId, game) {
      const { data, error } = await client.rpc("submit_tournament_game", {
        ...gameParams(tournamentId, game),
      });
      fail("save the received game", error);
      return data as SubmitOutcome;
    },
    async submitReplay(tournamentId, { game, playedAt, matchId, entryId, confirmation, seen }) {
      const { data, error } = await client.rpc("submit_tournament_replay", {
        ...gameParams(tournamentId, game),
        p_match_id: matchId,
        p_entry_id: entryId,
        p_played_at: playedAt,
        p_seen: seen,
        p_number: confirmation?.number ?? null,
        p_blue_slot: confirmation?.blueSlot ?? null,
        p_known: (confirmation?.players ?? []).map(({ position, publicId }) => ({
          position,
          public_id: publicId,
        })),
      });
      fail("save the replay", error);
      return data as ReplayOutcome;
    },
    async listGames(tournamentId, statuses) {
      const { data, error } = await client.rpc("tournament_received_games", {
        p_tournament_id: tournamentId,
        p_statuses: statuses,
      });
      if (error && MISSING.has(error.code)) return [];
      fail("list the received games", error);
      return ((data ?? []) as GameRow[]).map(toGame);
    },
    async listTrackerAccounts(tournamentId) {
      const { data, error } = await client.rpc("tournament_tracker_accounts", {
        p_tournament_id: tournamentId,
      });
      fail("list the tracker accounts", error);
      return new Map(
        ((data ?? []) as { public_id: string; tracker_key: string }[]).map((row) => [
          row.public_id,
          row.tracker_key,
        ]),
      );
    },
    async confirm(tournamentId, gameId, { matchId, number, blueSlot, scoreboard, players }) {
      const { data, error } = await client.rpc("confirm_tournament_game", {
        p_tournament_id: tournamentId,
        p_game_id: gameId,
        p_match_id: matchId,
        p_number: number,
        p_blue_slot: blueSlot,
        p_previous: scoreboard?.previous ?? [],
        p_winners: scoreboard?.next ?? null,
        p_players: players.map(({ position, publicId }) => ({ position, public_id: publicId })),
      });
      fail("confirm the received game", error);
      return data === true;
    },
    async discard(tournamentId, gameId) {
      const { data, error } = await client
        .from(GAMES)
        .update({ status: "discarded" })
        .eq("id", gameId)
        .eq("tournament_id", tournamentId)
        .eq("status", "pending")
        .select("id");
      fail("discard the received game", error);
      return (data ?? []).length > 0;
    },
    async release(tournamentId, gameId) {
      const { data, error: readError } = await client
        .from(GAMES)
        .select("id")
        .eq("id", gameId)
        .eq("tournament_id", tournamentId)
        .neq("status", "pending");
      fail("read the received game", readError);
      if (!data?.length) return false;
      const { error } = await client.rpc("release_tournament_games", { p_game_ids: [gameId] });
      fail("release the received game", error);
      return true;
    },
    async findFeed(tournamentId) {
      const { data, error } = await client
        .from(FEEDS)
        .select("created_at, last_seen_at")
        .eq("tournament_id", tournamentId)
        .maybeSingle<{ created_at: string; last_seen_at: string | null }>();
      if (error && MISSING.has(error.code)) return null;
      fail("read the game feed", error);
      return data && { createdAt: data.created_at, lastSeenAt: data.last_seen_at };
    },
    async saveFeedKey(tournamentId, key) {
      const { error } = await client.from(FEEDS).upsert({
        tournament_id: tournamentId,
        key_hash: sha256(key),
        created_at: new Date().toISOString(),
        last_seen_at: null,
      });
      fail("save the game feed key", error);
    },
    async removeFeed(tournamentId) {
      const { error } = await client.from(FEEDS).delete().eq("tournament_id", tournamentId);
      fail("remove the game feed", error);
    },
    async findTournamentByKey(key) {
      const { data, error } = await client
        .from(FEEDS)
        .update({ last_seen_at: new Date().toISOString() })
        .eq("key_hash", sha256(key))
        .select("tournaments(id, slug, name, status)")
        .maybeSingle<{
          tournaments: { id: string; slug: string; name: string; status: string };
        }>();
      fail("find the tournament of a feed", error);
      if (!data) return null;
      const { id, slug, name, status } = data.tournaments;
      return { id, slug, name, isLive: status === "live" };
    },
  };
}
