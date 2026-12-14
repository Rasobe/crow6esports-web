import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ChatError,
  isChatError,
  type ChatMessage,
  type MatchChat,
} from "@/domain/tournaments/match-chat";

interface MessageRow {
  id: number;
  side: string;
  author_name: string;
  body: string;
  created_at: string;
}

const toMessage = (row: MessageRow, isMine: boolean): ChatMessage => ({
  id: row.id,
  side: row.side as ChatMessage["side"],
  author: row.author_name,
  body: row.body,
  sentAt: row.created_at,
  isMine,
});

/** Postgres: sin permiso. Las funciones del chat solo están cerradas a quien no tiene sesión. */
const PERMISSION_DENIED = "42501";

function check(action: string, error: { message: string; code?: string } | null): void {
  if (error?.code === PERMISSION_DENIED) throw new ChatError("login_required");
  if (error && isChatError(error.message)) throw new ChatError(error.message);
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la sesión del jugador: la base de datos comprueba que juega ese partido. */
export function createSupabasePlayerChat(client: SupabaseClient): MatchChat {
  return {
    async list(matchId, after) {
      const { data, error } = await client.rpc("my_match_messages", {
        p_match_id: matchId,
        p_after: after,
      });
      check("read the match chat", error);
      return ((data ?? []) as (MessageRow & { is_mine: boolean })[]).map((row) =>
        toMessage(row, row.is_mine),
      );
    },
    async send(matchId, body) {
      const { error } = await client.rpc("send_match_message", {
        p_match_id: matchId,
        p_body: body,
      });
      check("send the chat message", error);
    },
  };
}

/** Con la clave de servicio, solo para el panel. */
export function createSupabaseAdminChat(client: SupabaseClient): MatchChat {
  return {
    async list(matchId, after) {
      const { data, error } = await client.rpc("tournament_chat_messages", {
        p_match_id: matchId,
        p_after: after,
      });
      check("read the match chat", error);
      return ((data ?? []) as MessageRow[]).map((row) => toMessage(row, row.side === "admin"));
    },
    async send(matchId, body) {
      const { error } = await client
        .from("tournament_messages")
        .insert({ match_id: matchId, author_name: "Admin", body });
      check("send the chat message", error);
    },
  };
}
