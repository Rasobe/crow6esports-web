import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ChatError,
  isChatError,
  type ChatMessage,
  type ChatReport,
  type MatchChat,
  type PlayerMatchChat,
} from "@/domain/tournaments/match-chat";

interface MessageRow {
  id: number;
  side: string;
  author_name: string;
  body: string;
  created_at: string;
  is_hidden: boolean;
  file_name: string | null;
}

interface ReportRow {
  is_first: boolean;
  tournament_name: string;
  tournament_slug: string;
  match_id: string;
  author_name: string;
}

const toMessage = (row: MessageRow, isMine: boolean): ChatMessage => ({
  id: row.id,
  side: row.side as ChatMessage["side"],
  author: row.author_name,
  body: row.body,
  fileName: row.file_name,
  sentAt: row.created_at,
  isMine,
  isHidden: row.is_hidden,
});

/** Postgres: sin permiso. Las funciones del chat solo están cerradas a quien no tiene sesión. */
const PERMISSION_DENIED = "42501";

function check(action: string, error: { message: string; code?: string } | null): void {
  if (error?.code === PERMISSION_DENIED) throw new ChatError("login_required");
  if (error && isChatError(error.message)) throw new ChatError(error.message);
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la sesión del jugador: la base de datos comprueba que juega ese partido. */
export function createSupabasePlayerChat(client: SupabaseClient): PlayerMatchChat {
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
    async checkCanAttach(matchId) {
      const { error } = await client.rpc("check_match_message", {
        p_match_id: matchId,
        p_with_file: true,
      });
      check("check the chat attachment", error);
    },
    async send(matchId, body, fileName) {
      const { error } = await client.rpc("send_match_message", {
        p_match_id: matchId,
        p_body: body,
        p_file: fileName,
      });
      check("send the chat message", error);
    },
    async canReadFile(fileName) {
      const { data, error } = await client.rpc("can_read_chat_file", { p_file: fileName });
      check("check the chat file", error);
      return data === true;
    },
    async report(messageId): Promise<ChatReport> {
      const { data, error } = await client
        .rpc("report_match_message", { p_message_id: messageId })
        .single<ReportRow>();
      check("report the chat message", error);
      if (!data) throw new Error("Could not report the chat message: no row");
      return {
        isFirst: data.is_first,
        tournamentName: data.tournament_name,
        tournamentSlug: data.tournament_slug,
        matchId: data.match_id,
        author: data.author_name,
      };
    },
  };
}

/** Con la clave de servicio, solo para el panel: ve el texto oculto y a quién se ha silenciado. */
export function createSupabaseAdminChat(client: SupabaseClient): MatchChat {
  return {
    async list(matchId, after) {
      const { data, error } = await client.rpc("tournament_chat_messages", {
        p_match_id: matchId,
        p_after: after,
      });
      check("read the match chat", error);
      return ((data ?? []) as (MessageRow & { is_muted: boolean })[]).map((row) => ({
        ...toMessage(row, row.side === "admin"),
        isMuted: row.is_muted,
      }));
    },
    // El staff no tiene límite de archivos
    async checkCanAttach() {},
    async send(matchId, body, fileName) {
      const { error } = await client
        .from("tournament_messages")
        .insert({ match_id: matchId, author_name: "Admin", body, file_name: fileName });
      check("send the chat message", error);
    },
  };
}
