import type { SupabaseClient } from "@supabase/supabase-js";
import type { PublicEntry } from "@/domain/tournaments/entry";
import {
  isRegistrationError,
  RegistrationWriteError,
  type EntryStatus,
} from "@/domain/tournaments/registration";
import type { Playlist } from "@/domain/players/rl-profile";
import type { TournamentStatus } from "@/domain/tournaments/tournament";
import type {
  EditableRoster,
  TournamentAccount,
  TournamentDirectory,
} from "@/domain/tournaments/tournament.repository";
import { teamLogoPath } from "@/infrastructure/teams/team.supabase-repository";
import {
  toMatch,
  toTournament,
  type TournamentMatchRow,
  type TournamentRow,
} from "./tournament-admin.supabase-repository";

interface PublicEntryRow {
  id: string;
  /** Falta si no está su migración. */
  team_id?: string | null;
  name: string;
  tag: string | null;
  logo_file: string | null;
  status: string;
  seed: number | null;
  checked_in_at: string | null;
  /** Falta si no está su migración. */
  disqualified_at?: string | null;
  players: {
    public_id: string | null;
    display_name: string;
    is_starter: boolean;
    rank: string | null;
  }[];
}

interface MyEntryRow {
  id: string;
  name: string;
  status: string;
  checked_in_at: string | null;
  can_manage: boolean;
}

interface RosterOptionRow {
  entry_id: string;
  public_id: string;
  display_name: string;
  role: string;
}

interface SummaryRow {
  slug: string;
  name: string;
  mode: string;
  tournament_status: string;
  starts_at: string;
}

type TeamTournamentRow = SummaryRow & { entry_id: string; entry_name: string };
type PlayedTournamentRow = TeamTournamentRow & { is_starter: boolean };

interface MyTournamentRow extends SummaryRow {
  entry_id: string;
  entry_name: string;
  entry_status: string;
  checked_in_at: string | null;
  can_manage: boolean;
  is_starter: boolean | null;
  has_next_match: boolean;
  next_rival: string | null;
}

const toSummary = (row: SummaryRow) => ({
  slug: row.slug,
  name: row.name,
  mode: row.mode as Playlist,
  status: row.tournament_status as TournamentStatus,
  startsAt: row.starts_at,
});

const toEntry = (row: PublicEntryRow): PublicEntry => ({
  id: row.id,
  teamId: row.team_id ?? null,
  name: row.name,
  tag: row.tag,
  logoUrl: row.logo_file ? teamLogoPath(row.logo_file) : null,
  status: row.status as EntryStatus,
  seed: row.seed,
  checkedInAt: row.checked_in_at,
  disqualifiedAt: row.disqualified_at ?? null,
  players: row.players.map((player) => ({
    publicId: player.public_id,
    displayName: player.display_name,
    isStarter: player.is_starter,
    rank: player.rank,
  })),
});

/** Lectura con las funciones públicas: los borradores y lo pendiente no salen de la base. */
export function createSupabaseTournamentDirectory(client: SupabaseClient): TournamentDirectory {
  const read = async <T>(fn: string, args: Record<string, unknown> = {}): Promise<T[]> => {
    const { data, error } = await client.rpc(fn, args);
    if (error) throw new Error(`Could not run ${fn}: ${error.message}`);
    return (data ?? []) as T[];
  };

  return {
    listPublic: async () => (await read<TournamentRow>("public_tournaments")).map(toTournament),
    async findBySlug(slug) {
      const [row] = await read<TournamentRow>("tournament_by_slug", { p_slug: slug });
      return row ? toTournament(row) : null;
    },
    listEntries: async (slug) =>
      (await read<PublicEntryRow>("tournament_public_entries", { p_slug: slug })).map(toEntry),
    listMatches: async (slug) =>
      (await read<TournamentMatchRow>("tournament_public_matches", { p_slug: slug })).map(toMatch),
    listForPlayer: async (publicId) =>
      (await read<PlayedTournamentRow>("player_tournaments", { p_public_id: publicId })).map(
        (row) => ({
          ...toSummary(row),
          entryId: row.entry_id,
          entryName: row.entry_name,
          isStarter: row.is_starter,
        }),
      ),
    listForTeam: async (teamId) =>
      (await read<TeamTournamentRow>("team_tournaments", { p_team_id: teamId })).map((row) => ({
        ...toSummary(row),
        entryId: row.entry_id,
        entryName: row.entry_name,
      })),
  };
}

/** Con el cliente de la sesión del jugador: los permisos los aplica la base de datos. */
export function createSupabaseTournamentAccount(client: SupabaseClient): TournamentAccount {
  const call = async <T>(fn: string, args: Record<string, unknown> = {}): Promise<T> => {
    const { data, error } = await client.rpc(fn, args);
    if (error && isRegistrationError(error.message))
      throw new RegistrationWriteError(error.message);
    if (error) throw new Error(`Could not run ${fn}: ${error.message}`);
    return data as T;
  };

  return {
    async myTournaments() {
      const rows = await call<MyTournamentRow[] | null>("my_tournaments");
      return (rows ?? []).map((row) => ({
        ...toSummary(row),
        entry: {
          id: row.entry_id,
          name: row.entry_name,
          status: row.entry_status as EntryStatus,
          checkedInAt: row.checked_in_at,
          canManage: row.can_manage,
        },
        isStarter: row.is_starter,
        nextMatch: row.has_next_match ? { rival: row.next_rival } : null,
      }));
    },
    async myEntries(slug) {
      const rows = await call<MyEntryRow[] | null>("my_tournament_entries", { p_slug: slug });
      return (rows ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        status: row.status as EntryStatus,
        checkedInAt: row.checked_in_at,
        canManage: row.can_manage,
      }));
    },
    registerTeam: (slug, teamId, { starters, substitutes }) =>
      call("register_tournament_team", {
        p_slug: slug,
        p_team_id: teamId,
        p_starters: starters,
        p_substitutes: substitutes,
      }),
    registerSolo: (slug) => call("register_tournament_solo", { p_slug: slug }),
    withdraw: (entryId) => call("withdraw_tournament_entry", { p_entry_id: entryId }),
    checkIn: (entryId) => call("check_in_tournament_entry", { p_entry_id: entryId }),
    async myRosterOptions(slug) {
      const rows = await call<RosterOptionRow[] | null>("my_tournament_roster_options", {
        p_slug: slug,
      });
      const byEntry = new Map<string, EditableRoster>();
      for (const row of rows ?? []) {
        const roster = byEntry.get(row.entry_id) ?? { entryId: row.entry_id, players: [] };
        roster.players.push({
          publicId: row.public_id,
          displayName: row.display_name,
          role: row.role === "starter" || row.role === "substitute" ? row.role : "",
        });
        byEntry.set(row.entry_id, roster);
      }
      return [...byEntry.values()];
    },
    updateRoster: (entryId, { starters, substitutes }) =>
      call("update_tournament_roster", {
        p_entry_id: entryId,
        p_starters: starters,
        p_substitutes: substitutes,
      }),
  };
}
