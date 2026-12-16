import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ChatModeration,
  ModeratedMessage,
  MutedPlayer,
  ReportedMessage,
} from "@/domain/tournaments/chat-moderation";

interface MessageRow {
  id: number;
  match_id: string;
  user_id: string | null;
  author_name: string;
  hidden_at: string | null;
  tournament_matches: { tournament_id: string } | null;
}

interface ReportRow {
  message_id: number;
  match_id: string;
  author_name: string;
  body: string;
  sent_at: string;
  is_hidden: boolean;
  is_muted: boolean;
  report_count: number;
  first_reported_at: string;
}

interface MutedRow {
  user_id: string;
  name: string;
  muted_at: string;
  muted_by: string;
  reason: string | null;
}

const toMessage = (row: MessageRow): ModeratedMessage => ({
  id: row.id,
  matchId: row.match_id,
  userId: row.user_id,
  author: row.author_name,
  isHidden: row.hidden_at !== null,
});

const toReport = (row: ReportRow): ReportedMessage => ({
  messageId: row.message_id,
  matchId: row.match_id,
  author: row.author_name,
  body: row.body,
  sentAt: row.sent_at,
  isHidden: row.is_hidden,
  isMuted: row.is_muted,
  reportCount: row.report_count,
  firstReportedAt: row.first_reported_at,
});

const toMuted = (row: MutedRow): MutedPlayer => ({
  userId: row.user_id,
  name: row.name,
  mutedAt: row.muted_at,
  mutedBy: row.muted_by,
  reason: row.reason,
});

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la clave de servicio: el panel ya ha comprobado que es del staff. */
export function createSupabaseChatModeration(client: SupabaseClient): ChatModeration {
  return {
    async findMessage(tournamentId, messageId) {
      const { data, error } = await client
        .from("tournament_messages")
        .select("id, match_id, user_id, author_name, hidden_at, tournament_matches(tournament_id)")
        .eq("id", messageId)
        .maybeSingle<MessageRow>();
      fail("find the chat message", error);
      return data?.tournament_matches?.tournament_id === tournamentId ? toMessage(data) : null;
    },

    async setHidden(messageId, isHidden, adminEmail) {
      const { error } = await client
        .from("tournament_messages")
        .update(
          isHidden
            ? { hidden_at: new Date().toISOString(), hidden_by: adminEmail }
            : { hidden_at: null, hidden_by: null },
        )
        .eq("id", messageId);
      fail("hide the chat message", error);
    },

    async resolveReports(messageId, adminEmail) {
      const { error } = await client
        .from("tournament_message_reports")
        .update({ resolved_at: new Date().toISOString(), resolved_by: adminEmail })
        .eq("message_id", messageId)
        .is("resolved_at", null);
      fail("resolve the chat reports", error);
    },

    async mute(tournamentId, userId, { adminEmail, reason }) {
      const { error } = await client
        .from("tournament_chat_mutes")
        .upsert(
          { tournament_id: tournamentId, user_id: userId, muted_by: adminEmail, reason },
          { onConflict: "tournament_id,user_id", ignoreDuplicates: true },
        );
      fail("mute the player", error);
    },

    async unmute(tournamentId, userId) {
      const { error } = await client
        .from("tournament_chat_mutes")
        .delete()
        .eq("tournament_id", tournamentId)
        .eq("user_id", userId);
      fail("unmute the player", error);
    },

    async listReports(tournamentId) {
      const { data, error } = await client.rpc("tournament_open_chat_reports", {
        p_tournament_id: tournamentId,
      });
      fail("list the chat reports", error);
      return ((data ?? []) as ReportRow[]).map(toReport);
    },

    async listMuted(tournamentId) {
      const { data, error } = await client.rpc("tournament_muted_players", {
        p_tournament_id: tournamentId,
      });
      fail("list the muted players", error);
      return ((data ?? []) as MutedRow[]).map(toMuted);
    },
  };
}
