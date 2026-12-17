import type { SupabaseClient } from "@supabase/supabase-js";
import { logoContentType } from "@/domain/pickem/team-logo";
import { isRankReviewStatus } from "@/domain/players/rank-review";
import {
  isTeamError,
  isTeamRole,
  TeamWriteError,
  type TeamRole,
  type TeamSummary,
} from "@/domain/teams/team";
import type { TeamAccount, TeamDirectory, TeamLogoFiles } from "@/domain/teams/team.repository";
import { toDeclaredRanks, type RankRow } from "@/infrastructure/players/player-ranks";

const LOGO_BUCKET = "team-logos";

export const teamLogoPath = (fileName: string) => `/api/teams/logos/${fileName}`;

interface TeamRow {
  id: string;
  name: string;
  tag: string;
  logo_file: string | null;
}

interface RosterRow {
  public_id: string;
  display_name: string;
  avatar_url: string | null;
  role: string;
  plays: boolean;
  joined_at: string;
  ranks: RankRow[] | null;
  rank_status: string | null;
}

// Un valor inesperado no da permisos: se trata como miembro raso
const toRole = (raw: string): TeamRole => (isTeamRole(raw) ? raw : "member");

const toSummary = (row: TeamRow): TeamSummary => ({
  id: row.id,
  name: row.name,
  tag: row.tag,
  logoUrl: row.logo_file ? teamLogoPath(row.logo_file) : null,
});

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Las funciones de la base de datos cortan con un código conocido; lo demás es un fallo real. */
function failWrite(action: string, error: { message: string } | null): void {
  if (!error) return;
  if (isTeamError(error.message)) throw new TeamWriteError(error.message);
  throw new Error(`Could not ${action}: ${error.message}`);
}

export function createSupabaseTeamDirectory(client: SupabaseClient): TeamDirectory {
  return {
    async findById(teamId) {
      const [team, roster] = await Promise.all([
        client.from("teams").select("id, name, tag, logo_file").eq("id", teamId).maybeSingle(),
        client.rpc("team_roster", { p_team_id: teamId }),
      ]);
      fail("read the team", team.error);
      fail("read the team roster", roster.error);
      if (!team.data) return null;
      return {
        ...toSummary(team.data as TeamRow),
        members: ((roster.data ?? []) as RosterRow[]).map((row) => ({
          publicId: row.public_id,
          displayName: row.display_name,
          avatarUrl: row.avatar_url,
          role: toRole(row.role),
          plays: row.plays,
          joinedAt: row.joined_at,
          ranks: toDeclaredRanks(row.ranks ?? []),
          rankStatus: isRankReviewStatus(row.rank_status) ? row.rank_status : null,
        })),
      };
    },

    async previewInvite(token) {
      const { data, error } = await client.rpc("team_invite_preview", { p_token: token });
      fail("read the team invite", error);
      const [row] = (data ?? []) as (TeamRow & { team_id: string; members: number })[];
      return row ? { ...toSummary({ ...row, id: row.team_id }), members: row.members } : null;
    },

    async listForPlayer(publicId) {
      const { data, error } = await client.rpc("player_teams", { p_public_id: publicId });
      fail("read the player teams", error);
      return ((data ?? []) as (TeamRow & { role: string })[]).map((row) => ({
        ...toSummary(row),
        role: toRole(row.role),
      }));
    },
  };
}

/** Con el cliente de la sesión del jugador: los permisos los aplica la base de datos. */
export function createSupabaseTeamAccount(client: SupabaseClient): TeamAccount {
  const call = async <T>(action: string, fn: string, args: Record<string, unknown> = {}) => {
    const { data, error } = await client.rpc(fn, args);
    failWrite(action, error);
    return data as T;
  };

  return {
    async listMine() {
      const rows = await call<(TeamRow & { role: string; members: number })[]>(
        "read my teams",
        "my_teams",
      );
      return (rows ?? []).map((row) => ({
        ...toSummary(row),
        role: toRole(row.role),
        members: row.members,
      }));
    },
    create: (draft) =>
      call<string>("create the team", "create_team", { p_name: draft.name, p_tag: draft.tag }),
    update: (teamId, draft) =>
      call<void>("update the team", "update_team", {
        p_team_id: teamId,
        p_name: draft.name,
        p_tag: draft.tag,
      }),
    setLogo: (teamId, logoFile) =>
      call<void>("set the team logo", "set_team_logo", {
        p_team_id: teamId,
        p_logo_file: logoFile,
      }),
    inviteToken: (teamId) =>
      call<string>("read the invite", "team_invite_token", { p_team_id: teamId }),
    regenerateInvite: (teamId) =>
      call<string>("regenerate the invite", "regenerate_team_invite", { p_team_id: teamId }),
    join: (token) => call<string>("join the team", "join_team", { p_token: token }),
    leave: (teamId) => call<void>("leave the team", "leave_team", { p_team_id: teamId }),
    removeMember: (teamId, publicId) =>
      call<void>("remove the member", "remove_team_member", {
        p_team_id: teamId,
        p_public_id: publicId,
      }),
    transferCaptain: (teamId, publicId) =>
      call<void>("transfer the captaincy", "transfer_team_captain", {
        p_team_id: teamId,
        p_public_id: publicId,
      }),
    setManager: (teamId, publicId, isManager) =>
      call<void>("change the manager", "set_team_manager", {
        p_team_id: teamId,
        p_public_id: publicId,
        p_is_manager: isManager,
      }),
    setPlays: (teamId, publicId, plays) =>
      call<void>("change the member role", "set_team_member_plays", {
        p_team_id: teamId,
        p_public_id: publicId,
        p_plays: plays,
      }),
    remove: (teamId) => call<void>("delete the team", "delete_team", { p_team_id: teamId }),
  };
}

/** Bucket privado: solo el servidor, con la clave de servicio, escribe y lee. */
export function createSupabaseTeamLogoFiles(client: SupabaseClient): TeamLogoFiles {
  return {
    async save(fileName, bytes) {
      const { error } = await client.storage
        .from(LOGO_BUCKET)
        .upload(fileName, bytes, { contentType: logoContentType(bytes) });
      if (error) throw new Error(`Could not save the team logo: ${error.message}`);
    },
    async read(fileName) {
      const { data, error } = await client.storage.from(LOGO_BUCKET).download(fileName);
      return error ? null : data;
    },
  };
}
