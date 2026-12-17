import {
  isValidLogo,
  isValidSmallLogo,
  logoFileName,
  smallLogoFileName,
} from "@/domain/pickem/team-logo";
import {
  canManageTeam,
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
  type TeamRole,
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

export type MemberAction =
  | "leave"
  | "remove_member"
  | "transfer_captain"
  | "delete"
  | "new_invite"
  | "make_manager"
  | "remove_manager"
  | "make_staff"
  | "make_player";

export const MEMBER_ACTIONS: readonly MemberAction[] = [
  "leave",
  "remove_member",
  "transfer_captain",
  "delete",
  "new_invite",
  "make_manager",
  "remove_manager",
  "make_staff",
  "make_player",
];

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
    make_manager: () => account.setManager(teamId, publicId, true),
    remove_manager: () => account.setManager(teamId, publicId, false),
    make_staff: () => account.setPlays(teamId, publicId, false),
    make_player: () => account.setPlays(teamId, publicId, true),
  };
  return attempt(async () => {
    await run[action]();
  });
}

/** La copia pequeña no es imprescindible: si no se guarda, se sirve el logo entero. */
async function saveSmallCopy(files: TeamLogoFiles, fileName: string, bytes: Uint8Array) {
  try {
    await files.save(fileName, bytes);
  } catch (error) {
    console.error("The small team logo could not be saved", error);
  }
}

export async function uploadTeamLogo(
  account: TeamAccount,
  files: TeamLogoFiles,
  teamId: string,
  bytes: Uint8Array,
  now: number,
  /** La copia pequeña; si falta o no vale, se sirve el logo entero en su lugar. */
  small: Uint8Array | null = null,
): Promise<TeamResult> {
  if (!isTeamId(teamId)) return fail("not_found");
  if (!isValidLogo(bytes)) return fail("invalid_logo");
  const mine = await account.listMine();
  if (!mine.some((team) => team.id === teamId && canManageTeam(team.role))) {
    return fail("not_manager");
  }
  const fileName = logoFileName(teamId, now);
  await files.save(fileName, bytes);
  if (small && isValidSmallLogo(small))
    await saveSmallCopy(files, smallLogoFileName(fileName), small);
  return attempt(() => account.setLogo(teamId, fileName));
}

/** `guest` sin sesión; `visitor` con sesión pero fuera del equipo. */
export type TeamViewerRole = "guest" | "visitor" | TeamRole;

export interface TeamPage {
  team: Team;
  role: TeamViewerRole;
  /** El identificador público de quien mira, para saber cuál es su fila. */
  viewerPublicId: string | null;
  /** Solo para el dueño y los managers. */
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
  const role: TeamViewerRole = !account ? "guest" : (member?.role ?? "visitor");
  const manages = member ? canManageTeam(member.role) : false;
  const inviteToken = manages && account ? await account.inviteToken(teamId) : null;
  return { team, role, viewerPublicId, inviteToken };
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
