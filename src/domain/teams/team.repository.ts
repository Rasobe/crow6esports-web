import type { MyTeam, Team, TeamDraft, TeamInvitePreview, TeamRole, TeamSummary } from "./team";

/** Lectura pública de equipos: no necesita sesión. */
export interface TeamDirectory {
  findById(teamId: string): Promise<Team | null>;
  previewInvite(token: string): Promise<TeamInvitePreview | null>;
  listForPlayer(publicId: string): Promise<(TeamSummary & { role: TeamRole })[]>;
}

/**
 * Lo que hace con sus equipos el jugador que ha entrado. Actúa con su sesión: los permisos los
 * comprueba la base de datos y los fallos llegan como `TeamWriteError`.
 */
export interface TeamAccount {
  listMine(): Promise<MyTeam[]>;
  create(draft: TeamDraft): Promise<string>;
  update(teamId: string, draft: TeamDraft): Promise<void>;
  setLogo(teamId: string, logoFile: string): Promise<void>;
  inviteToken(teamId: string): Promise<string>;
  regenerateInvite(teamId: string): Promise<string>;
  join(token: string): Promise<string>;
  leave(teamId: string): Promise<void>;
  removeMember(teamId: string, publicId: string): Promise<void>;
  transferCaptain(teamId: string, publicId: string): Promise<void>;
  setManager(teamId: string, publicId: string, isManager: boolean): Promise<void>;
  setPlays(teamId: string, publicId: string, plays: boolean): Promise<void>;
  remove(teamId: string): Promise<void>;
}

export interface TeamLogoFiles {
  save(fileName: string, bytes: Uint8Array): Promise<void>;
  read(fileName: string): Promise<Blob | null>;
}
