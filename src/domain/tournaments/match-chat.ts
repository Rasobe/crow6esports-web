import type { SeriesSlot } from "@/domain/brackets/series";

export const CHAT_MESSAGE_MAX = 500;
/** Archivos por equipo y partido. Lo hace cumplir la base de datos (`check_match_message`). */
export const CHAT_FILES_MAX = 10;

export interface ChatMessage {
  id: number;
  side: SeriesSlot | "admin";
  author: string;
  body: string;
  /** La captura o la repetición adjunta; null si no lleva. */
  fileName: string | null;
  sentAt: string;
  isMine: boolean;
  /** Lo ha ocultado el staff: el jugador lo recibe sin texto. */
  isHidden: boolean;
  /** Solo en el panel: su autor está silenciado en el torneo. */
  isMuted?: boolean;
}

/** El chat de los partidos, visto por quien escribe: un jugador con su sesión o un admin. */
export interface MatchChat {
  /** Los posteriores a ese id, del más antiguo al más nuevo. */
  list(matchId: string, after: number): Promise<ChatMessage[]>;
  /** Falla con el motivo si no podría mandar un archivo: se mira antes de guardarlo. */
  checkCanAttach(matchId: string): Promise<void>;
  /** `fileName` es una prueba ya guardada; con ella el texto puede ir vacío. */
  send(matchId: string, body: string, fileName: string | null): Promise<void>;
}

/** Lo que hace falta para avisar al staff de un reporte. */
export interface ChatReport {
  /** Nadie lo tenía reportado aún: solo entonces se avisa. */
  isFirst: boolean;
  tournamentName: string;
  tournamentSlug: string;
  matchId: string;
  author: string;
}

/** El chat con la sesión de un jugador, que además puede reportar lo que escribe el rival. */
export interface PlayerMatchChat extends MatchChat {
  /** Si puede abrir esa prueba: juega el partido y el mensaje no está oculto. */
  canReadFile(fileName: string): Promise<boolean>;
  report(messageId: number): Promise<ChatReport>;
}

const CHAT_ERRORS = [
  "login_required",
  "not_in_match",
  "too_fast",
  "muted",
  "file_limit",
  "not_reportable",
] as const;
export type ChatErrorCode = (typeof CHAT_ERRORS)[number];

export const isChatError = (code: string): code is ChatErrorCode =>
  CHAT_ERRORS.some((known) => known === code);

/** La base de datos no deja leer o escribir ese chat. */
export class ChatError extends Error {
  constructor(readonly code: ChatErrorCode) {
    super(code);
    this.name = "ChatError";
  }
}
