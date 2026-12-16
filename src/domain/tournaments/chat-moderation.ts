/** Un mensaje del chat con reportes de jugadores que el staff aún no ha revisado. */
export interface ReportedMessage {
  messageId: number;
  matchId: string;
  author: string;
  body: string;
  sentAt: string;
  isHidden: boolean;
  /** Su autor ya está silenciado en el torneo. */
  isMuted: boolean;
  reportCount: number;
  firstReportedAt: string;
}

/** Alguien que no puede escribir en los chats del torneo. */
export interface MutedPlayer {
  userId: string;
  name: string;
  mutedAt: string;
  mutedBy: string;
  reason: string | null;
}

/** Un mensaje visto por el staff, con quién lo escribió. */
export interface ModeratedMessage {
  id: number;
  matchId: string;
  /** Null si lo escribió un admin. */
  userId: string | null;
  author: string;
  isHidden: boolean;
}

/** Lo que el staff hace con el chat de un torneo. */
export interface ChatModeration {
  /** Null si no existe o no es de ese torneo. */
  findMessage(tournamentId: string, messageId: number): Promise<ModeratedMessage | null>;
  setHidden(messageId: number, isHidden: boolean, adminEmail: string): Promise<void>;
  /** Da por revisados sus reportes abiertos. */
  resolveReports(messageId: number, adminEmail: string): Promise<void>;
  mute(
    tournamentId: string,
    userId: string,
    mute: { adminEmail: string; reason: string | null },
  ): Promise<void>;
  unmute(tournamentId: string, userId: string): Promise<void>;
  listReports(tournamentId: string): Promise<ReportedMessage[]>;
  listMuted(tournamentId: string): Promise<MutedPlayer[]>;
}
