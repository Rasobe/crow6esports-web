import type { SeriesSlot } from "@/domain/brackets/series";

export const CHAT_MESSAGE_MAX = 500;

export interface ChatMessage {
  id: number;
  side: SeriesSlot | "admin";
  author: string;
  body: string;
  sentAt: string;
  isMine: boolean;
}

/** El chat de los partidos, visto por quien escribe: un jugador con su sesión o un admin. */
export interface MatchChat {
  /** Los posteriores a ese id, del más antiguo al más nuevo. */
  list(matchId: string, after: number): Promise<ChatMessage[]>;
  send(matchId: string, body: string): Promise<void>;
}

const CHAT_ERRORS = ["login_required", "not_in_match", "too_fast"] as const;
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
