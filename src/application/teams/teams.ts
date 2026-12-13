import { isValidLogo, logoFileName } from "@/domain/pickem/team-logo";
import {
  isInviteToken,
  isTeamId,
  TeamWriteError,
  validateTeamDraft,
  type MyTeam,
  type Team,
  type TeamDraft,
  type TeamDraftError,
  type TeamError,
  type TeamInvitePreview,
} from "@/domain/teams/team";
import type { TeamAccount, TeamDirectory, TeamLogoFiles } from "@/domain/teams/team.repository";

export type TeamActionError = TeamError | TeamDraftError | "not_found" | "invalid_logo";
export type TeamResult<T = void> = { ok: true; value: T } | { ok: false; error: TeamActionError };

const ok = <T>(value: T): TeamResult<T> => ({ ok: true, value });
const fail = (error: TeamActionError): TeamResult<never> => ({ ok: false, error });

/** Los rechazos conocidos de la base de datos se devuelven como resultado; el resto se propaga. */
async function attempt<T>(action: () => Promise<T>): Promise<TeamResult<T>> {
  try {
    return ok(await action());
  } catch (error) {
    if (error instanceof TeamWriteError) return fail(error.code);
    throw error;
  }
}

export const listMyTeams = (account: TeamAccount): Promise<MyTeam[]> => account.listMine();

export function createTeam(account: TeamAccount, raw: TeamDraft): Promise<TeamResult<string>> {
  const draft = validateTeamDraft(raw);
  if (typeof draft === "string") return Promise.resolve(fail(draft));
  return attempt(() => account.create(draft));
}

export function updateTeam(
  account: TeamAccount,
  teamId: string,
  raw: TeamDraft,
): Promise<TeamResult> {
  if (!isTeamId(teamId)) return Promise.resolve(fail("not_found"));
  const draft = validateTeamDraft(raw);
  if (typeof draft === "string") return Promise.resolve(fail(draft));
  return attempt(() => account.update(teamId, draft));
}

export function joinTeam(account: TeamAccount, token: string): Promise<TeamResult<string>> {
  if (!isInviteToken(token)) return Promise.resolve(fail("invalid_invite"));
  return attempt(() => account.join(token));
}

export type MemberAction = "leave" | "remove_member" | "transfer_captain" | "delete" | "new_invite";

/** Las acciones sobre la plantilla: todas se comprueban en la base de datos. */
export function runMemberAction(
  account: TeamAccount,
  action: MemberAction,
  teamId: string,
  publicId = "",
): Promise<TeamResult> {
  if (!isTeamId(teamId)) return Promise.resolve(fail("not_found"));
  const run: Record<MemberAction, () => Promise<unknown>> = {
    leave: () => account.leave(teamId),
    remove_member: () => account.removeMember(teamId, publicId),
    transfer_captain: () => account.transferCaptain(teamId, publicId),
    delete: () => account.remove(teamId),
    new_invite: () => account.regenerateInvite(teamId),
  };
  return attempt(async () => {
    await run[action]();
  });
}

export async function uploadTeamLogo(
  account: TeamAccount,
  files: TeamLogoFiles,
  teamId: string,
  bytes: Uint8Array,
  now: number,
): Promise<TeamResult> {
  if (!isTeamId(teamId)) return fail("not_found");
  if (!isValidLogo(bytes)) return fail("invalid_logo");
  const mine = await account.listMine();
  if (!mine.some((team) => team.id === teamId && team.isCaptain)) return fail("not_captain");
  const fileName = logoFileName(teamId, now);
  await files.save(fileName, bytes);
  return attempt(() => account.setLogo(teamId, fileName));
}

export type TeamViewerRole = "guest" | "visitor" | "member" | "captain";

export interface TeamPage {
  team: Team;
  role: TeamViewerRole;
  /** Solo para el capitán. */
  inviteToken: string | null;
}

export async function getTeamPage(
  directory: TeamDirectory,
  account: TeamAccount | null,
  teamId: string,
  viewerPublicId: string | null,
): Promise<TeamPage | null> {
  if (!isTeamId(teamId)) return null;
  const team = await directory.findById(teamId);
  if (!team) return null;
  const member = team.members.find((item) => item.publicId === viewerPublicId);
  const role: TeamViewerRole = !account
    ? "guest"
    : !member
      ? "visitor"
      : member.isCaptain
        ? "captain"
        : "member";
  const inviteToken = role === "captain" && account ? await account.inviteToken(teamId) : null;
  return { team, role, inviteToken };
}

export const previewInvite = (
  directory: TeamDirectory,
  token: string,
): Promise<TeamInvitePreview | null> =>
  isInviteToken(token) ? directory.previewInvite(token) : Promise.resolve(null);

export type PlayerTeam = Awaited<ReturnType<TeamDirectory["listForPlayer"]>>[number];

/** Los equipos de un perfil público. Si fallan, el perfil se enseña igual, sin ellos. */
export async function listPlayerTeams(
  directory: TeamDirectory,
  publicId: string,
): Promise<PlayerTeam[]> {
  try {
    return await directory.listForPlayer(publicId);
  } catch (error) {
    console.error("Player teams could not be loaded", error);
    return [];
  }
}
