import type { ChatModeration } from "@/domain/tournaments/chat-moderation";

export type ModerationError = "message_not_found" | "not_mutable" | "not_muted";

/**
 * `summary` es lo que queda en el registro de decisiones; null si no ha cambiado nada, como al
 * pulsar dos veces. El texto del mensaje no se copia: el chat se borra pasado el torneo y el
 * registro se conserva.
 */
export type ModerationResult =
  | { ok: true; matchId: string | null; summary: string | null }
  | { ok: false; error: ModerationError };

interface Target {
  tournamentId: string;
  messageId: number;
  adminEmail: string;
}

const NOT_FOUND: ModerationResult = { ok: false, error: "message_not_found" };

/** Al ocultarlo se dan por revisados sus reportes. */
export async function hideMessage(
  moderation: ChatModeration,
  { tournamentId, messageId, adminEmail }: Target,
): Promise<ModerationResult> {
  const message = await moderation.findMessage(tournamentId, messageId);
  if (!message) return NOT_FOUND;
  await moderation.resolveReports(messageId, adminEmail);
  if (message.isHidden) return { ok: true, matchId: message.matchId, summary: null };
  await moderation.setHidden(messageId, true, adminEmail);
  return {
    ok: true,
    matchId: message.matchId,
    summary: `Oculta un mensaje de ${message.author} en el chat`,
  };
}

export async function showMessage(
  moderation: ChatModeration,
  { tournamentId, messageId, adminEmail }: Target,
): Promise<ModerationResult> {
  const message = await moderation.findMessage(tournamentId, messageId);
  if (!message) return NOT_FOUND;
  if (!message.isHidden) return { ok: true, matchId: message.matchId, summary: null };
  await moderation.setHidden(messageId, false, adminEmail);
  return {
    ok: true,
    matchId: message.matchId,
    summary: `Vuelve a mostrar un mensaje de ${message.author} en el chat`,
  };
}

/** El mensaje se queda como está. */
export async function dismissReports(
  moderation: ChatModeration,
  { tournamentId, messageId, adminEmail }: Target,
): Promise<ModerationResult> {
  const message = await moderation.findMessage(tournamentId, messageId);
  if (!message) return NOT_FOUND;
  await moderation.resolveReports(messageId, adminEmail);
  return {
    ok: true,
    matchId: message.matchId,
    summary: `Descarta los reportes de un mensaje de ${message.author}`,
  };
}

/** Silencia a quien escribió ese mensaje en todos los chats del torneo. */
export async function muteAuthor(
  moderation: ChatModeration,
  { tournamentId, messageId, adminEmail }: Target,
  reason: string | null,
): Promise<ModerationResult> {
  const message = await moderation.findMessage(tournamentId, messageId);
  if (!message) return NOT_FOUND;
  if (!message.userId) return { ok: false, error: "not_mutable" };
  const muted = await moderation.listMuted(tournamentId);
  if (muted.some(({ userId }) => userId === message.userId)) {
    return { ok: true, matchId: message.matchId, summary: null };
  }
  await moderation.mute(tournamentId, message.userId, { adminEmail, reason });
  await moderation.resolveReports(messageId, adminEmail);
  return {
    ok: true,
    matchId: message.matchId,
    summary: `Silencia a ${message.author} en el chat del torneo`,
  };
}

export async function unmutePlayer(
  moderation: ChatModeration,
  { tournamentId, userId }: { tournamentId: string; userId: string },
): Promise<ModerationResult> {
  const player = (await moderation.listMuted(tournamentId)).find(
    (muted) => muted.userId === userId,
  );
  if (!player) return { ok: false, error: "not_muted" };
  await moderation.unmute(tournamentId, userId);
  return { ok: true, matchId: null, summary: `Deja volver a escribir a ${player.name} en el chat` };
}
