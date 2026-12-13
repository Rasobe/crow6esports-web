import type { DeclaredRank } from "@/domain/players/rl-profile";

/** Titulares (hasta 3 en 3v3) más suplentes: de sobra para cualquier modalidad. */
export const TEAM_MAX_MEMBERS = 8;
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

export interface MyTeam extends TeamSummary {
  isCaptain: boolean;
  members: number;
}

export interface TeamMember {
  publicId: string;
  displayName: string;
  avatarUrl: string | null;
  isCaptain: boolean;
  joinedAt: string;
  ranks: DeclaredRank[];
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
  "not_captain",
  "name_taken",
  "too_many_teams",
  "too_many_memberships",
  "invalid_invite",
  "already_member",
  "team_full",
  "captain_cannot_leave",
  "invalid_member",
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
