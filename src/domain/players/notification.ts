export const NOTIFICATION_KINDS = [
  "check_in_open",
  "match_ready",
  "second_day",
  "result_reported",
  "call_taken",
  "rank_verified",
  "rank_rejected",
  "announcement",
  "tournament_ban",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Lo justo para escribir el texto en el idioma de quien lo lee. */
export interface NotificationData {
  /** Torneo del aviso; no lo llevan los de la cuenta, como la verificación de rangos. */
  tournament?: string;
  /** Número del partido, si es de uno. */
  match?: number;
  /** "Crow 6 vs Nova". */
  teams?: string;
  /** Equipo que ha puesto el resultado. */
  reporter?: string;
  /** Hasta cuándo se puede responder (ISO). */
  until?: string;
  /** Queda poco para que acabe ese plazo: el aviso lleva otro texto. */
  isLastCall?: boolean;
  /** Cuándo empieza el partido (ISO). */
  startsAt?: string;
  /** Texto de un anuncio del staff o motivo de un veto. */
  message?: string;
}

/** Un aviso de la campana. */
export interface PlayerNotification {
  id: number;
  kind: NotificationKind;
  data: NotificationData;
  /** Ruta sin idioma; null si no lleva a ningún sitio. */
  linkPath: string | null;
  createdAt: string;
  isRead: boolean;
}

/** Lo que se reparte entre los jugadores de unas inscripciones. */
export interface TournamentNotification {
  /** Única por aviso: el mismo no llega dos veces a la misma persona. */
  key: string;
  kind: NotificationKind;
  entryIds: readonly string[];
  data: NotificationData;
  linkPath: string | null;
}

/** Un aviso para una sola persona. */
export type UserNotification = Omit<TournamentNotification, "entryIds">;

/** El servidor deja avisos a los jugadores. */
export interface NotificationOutbox {
  /** Entre los jugadores activos de esas inscripciones del torneo. */
  deliver(tournamentId: string, notifications: readonly TournamentNotification[]): Promise<void>;
  notifyUser(userId: string, notification: UserNotification): Promise<void>;
  /** Quita ese aviso a todos los que lo tengan, como al borrar un anuncio. */
  withdraw(key: string): Promise<void>;
}

/** Los avisos de un jugador, con su sesión. */
export interface NotificationInbox {
  /** Los últimos, primero el más reciente. */
  list(limit: number): Promise<PlayerNotification[]>;
  countUnread(): Promise<number>;
  markAllRead(): Promise<void>;
}

export const isNotificationKind = (value: string): value is NotificationKind =>
  NOTIFICATION_KINDS.some((kind) => kind === value);
