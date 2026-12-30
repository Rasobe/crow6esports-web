import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isBadge,
  isFeaturedChoice,
  shownBadge,
  type BadgeDirectory,
  type EarnedBadge,
} from "@/domain/players/badge";
import type { BadgeLedger } from "@/domain/tournaments/tournament-badges";

interface BadgeRow {
  badge: string;
  awarded_at: string;
  value: number | null;
  team_name: string | null;
  tournament_slug: string | null;
  tournament_name: string | null;
  event_slug: string | null;
  event_name: string | null;
  featured: string | null;
}

interface ShownRow {
  public_id: string;
  featured: string | null;
  badges: string[];
}

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

const toChoice = (value: string | null | undefined) => (isFeaturedChoice(value) ? value : null);

function toSource(row: BadgeRow): EarnedBadge["source"] {
  if (row.tournament_slug && row.tournament_name) {
    return { kind: "tournament", slug: row.tournament_slug, name: row.tournament_name };
  }
  return row.event_slug && row.event_name
    ? { kind: "predictions", slug: row.event_slug, name: row.event_name }
    : null;
}

export function createSupabaseBadgeDirectory(client: SupabaseClient): BadgeDirectory {
  return {
    async findForPlayer(publicId) {
      const { data, error } = await client.rpc("player_public_badges", { p_public_id: publicId });
      fail("read the player badges", error);
      const rows = (data ?? []) as BadgeRow[];
      return {
        earned: rows.flatMap((row) =>
          isBadge(row.badge)
            ? [
                {
                  badge: row.badge,
                  awardedAt: row.awarded_at,
                  value: row.value,
                  teamName: row.team_name,
                  source: toSource(row),
                },
              ]
            : [],
        ),
        choice: toChoice(rows[0]?.featured),
      };
    },

    async listShown() {
      const { data, error } = await client.rpc("player_directory_badges");
      fail("read the badges of the directory", error);
      return new Map(
        ((data ?? []) as ShownRow[]).flatMap((row) => {
          const badge = shownBadge(toChoice(row.featured), row.badges.filter(isBadge));
          return badge ? [[row.public_id, badge] as const] : [];
        }),
      );
    },
  };
}

/** Con la clave de servicio: los jugadores no pueden darse insignias. */
export function createSupabaseBadgeLedger(client: SupabaseClient): BadgeLedger {
  return {
    async listClosed() {
      const { data, error } = await client
        .from("tournament_badge_closings")
        .select("tournament_id");
      fail("read the tournaments with their badges given", error);
      return new Set(((data ?? []) as { tournament_id: string }[]).map((row) => row.tournament_id));
    },

    async awardTournament(tournamentId, awards, isFinal) {
      const { data, error } = await client.rpc("award_tournament_badges", {
        p_tournament_id: tournamentId,
        p_awards: awards.map(({ publicId, badge, teamName, value }) => ({
          public_id: publicId,
          badge,
          team_name: teamName,
          value,
        })),
        p_close: isFinal,
      });
      fail("give the tournament badges", error);
      return (data as number | null) ?? 0;
    },

    async awardAccounts() {
      const { data, error } = await client.rpc("award_account_badges");
      fail("give the account badges", error);
      return (data as number | null) ?? 0;
    },
  };
}
