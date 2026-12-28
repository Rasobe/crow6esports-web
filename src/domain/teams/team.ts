import type { RankReviewStatus } from "@/domain/players/rank-review";
import {
  PLAYLISTS,
  type DeclaredRank,
  type Playlist,
  type RlRank,
} from "@/domain/players/rl-profile";

/** Jugadores: titulares (hasta 3 en 3v3) más suplentes, de sobra para cualquier modalidad. */
export const TEAM_MAX_MEMBERS = 8;
/** Staff que no juega (un coach, por ejemplo), aparte de los jugadores. */
export const TEAM_MAX_STAFF = 2;
/** Además del dueño. */
export const TEAM_MAX_MANAGERS = 2;
export const TEAM_NAME_MIN = 2;
export const TEAM_NAME_MAX = 32;
const TAG = /^[A-Z0-9]{2,6}$/;
const INVITE_TOKEN = /^[a-f0-9]{16}$/;
const TEAM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface TeamSummary {
  id: string;
  name: string;
  tag: string;
  logoUrl: string | null;
}

/** El dueño lo puede todo; un manager gestiona el equipo pero no lo borra ni lo traspasa. */
export const TEAM_ROLES = ["owner", "manager", "member"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

export const isTeamRole = (value: string): value is TeamRole =>
  (TEAM_ROLES as readonly string[]).includes(value);

/** Quien puede tocar plantilla, logo e invitación. */
export const canManageTeam = (role: TeamRole | null) => role === "owner" || role === "manager";

/** Los nombres de quienes gestionan el equipo, el dueño primero. */
export const managerNames = (members: readonly TeamMember[]): string[] =>
  (["owner", "manager"] as const).flatMap((role) =>
    members.filter((member) => member.role === role).map((member) => member.displayName),
  );

export interface MyTeam extends TeamSummary {
  role: TeamRole;
  members: number;
}

export interface TeamMember {
  publicId: string;
  displayName: string;
  avatarUrl: string | null;
  role: TeamRole;
  /** False si es staff: no ocupa plaza de jugador ni puede salir en un roster de torneo. */
  plays: boolean;
  joinedAt: string;
  ranks: DeclaredRank[];
  /** La revisión del staff de esos rangos; null si nunca los ha enviado. */
  rankStatus: RankReviewStatus | null;
}

export interface Team extends TeamSummary {
  members: TeamMember[];
}

export interface TeamInvitePreview extends TeamSummary {
  members: number;
}

export interface TeamDraft {
  name: string;
  tag: string;
}

export type TeamDraftError = "invalid_name" | "invalid_tag";

/** Los fallos que devuelve la base de datos al escribir; la web los traduce tal cual. */
export const TEAM_ERRORS = [
  "login_required",
  "no_profile",
  "not_manager",
  "not_owner",
  "name_taken",
  "too_many_teams",
  "too_many_memberships",
  "invalid_invite",
  "already_member",
  "team_full",
  "captain_cannot_leave",
  "invalid_member",
  "too_many_managers",
  "staff_full",
] as const;
export type TeamError = (typeof TEAM_ERRORS)[number];

export const isTeamError = (value: string): value is TeamError =>
  (TEAM_ERRORS as readonly string[]).includes(value);

export const isTeamId = (value: string) => TEAM_ID.test(value);
export const isInviteToken = (value: string) => INVITE_TOKEN.test(value);

/** Espacios repetidos fuera; el tag siempre en mayúsculas. */
export function normalizeTeamDraft(raw: TeamDraft): TeamDraft {
  return {
    name: raw.name.trim().replace(/\s+/g, " "),
    tag: raw.tag.trim().toUpperCase(),
  };
}

export function validateTeamDraft(raw: TeamDraft): TeamDraft | TeamDraftError {
  const draft = normalizeTeamDraft(raw);
  if (draft.name.length < TEAM_NAME_MIN || draft.name.length > TEAM_NAME_MAX) {
    return "invalid_name";
  }
  if (!TAG.test(draft.tag)) return "invalid_tag";
  return draft;
}

export const isTeamFull = (members: number) => members >= TEAM_MAX_MEMBERS;

/** Fallo de escritura que la base de datos ha rechazado con un código conocido. */
export class TeamWriteError extends Error {
  constructor(readonly code: TeamError) {
    super(code);
    this.name = "TeamWriteError";
  }
}

export interface RosterSplit {
  players: TeamMember[];
  staff: TeamMember[];
}

export const splitRoster = (members: readonly TeamMember[]): RosterSplit => ({
  players: members.filter((member) => member.plays),
  staff: members.filter((member) => !member.plays),
});

/** Lo que puede hacer `viewer` sobre `target`; las mismas reglas que aplica la base de datos. */
export interface MemberPermissions {
  setManager: boolean;
  setPlays: boolean;
  transfer: boolean;
  remove: boolean;
}

export function memberPermissions(
  viewer: TeamRole | null,
  target: TeamMember,
  isSelf: boolean,
): MemberPermissions {
  const isOwner = viewer === "owner";
  const isManager = viewer === "manager";
  const targetIsOwner = target.role === "owner";
  return {
    setManager: isOwner && !isSelf,
    setPlays: isOwner || (isManager && !targetIsOwner),
    transfer: isOwner && !isSelf,
    remove: !isSelf && !targetIsOwner && (isOwner || (isManager && target.role === "member")),
  };
}

/** Una casilla de la plantilla: el rango de un modo, o null si no lo ha declarado. */
export interface RankSlot {
  playlist: Playlist;
  rank: RlRank | null;
}

/**
 * Lo que enseña la plantilla de los rangos de un jugador: los tres modos solo si el staff los ha
 * verificado. Mientras no, ni los rangos declarados.
 */
export type TeamMemberRanks =
  { kind: "verified"; slots: RankSlot[] } | { kind: "unverified" } | { kind: "none" };

export function teamMemberRanks(member: Pick<TeamMember, "ranks" | "rankStatus">): TeamMemberRanks {
  if (member.ranks.length === 0) return { kind: "none" };
  if (member.rankStatus !== "verified") return { kind: "unverified" };
  return {
    kind: "verified",
    slots: PLAYLISTS.map((playlist) => ({
      playlist,
      rank: member.ranks.find((entry) => entry.playlist === playlist)?.rank ?? null,
    })),
  };
}
