import type { PlayerAdminLogEntry } from "@/domain/players/player-admin";
import type { Translate } from "@/ui/i18n";

interface RankChange {
  playlist?: unknown;
  rank?: unknown;
  mmr?: unknown;
}

const text = (value: unknown, t: Translate) =>
  typeof value === "string" && value ? value : t("log.nothing");

const asRanks = (value: unknown): RankChange[] => (Array.isArray(value) ? value : []);

/** "Campeón I (1200)" */
function peakText(change: RankChange | undefined, t: Translate, rank: (rank: string) => string) {
  if (!change || typeof change.rank !== "string") return t("log.nothing");
  return `${rank(change.rank)}${typeof change.mmr === "number" ? ` (${change.mmr})` : ""}`;
}

/** Una línea por modo que ha cambiado: "2v2: — → Campeón I (1200)". */
function rankLines(details: Record<string, unknown>, t: Translate, rank: (rank: string) => string) {
  const before = asRanks(details.before);
  const after = asRanks(details.after);
  const playlists = [
    ...new Set([...before, ...after].map(({ playlist }) => String(playlist))),
  ].sort();
  return playlists.flatMap((playlist) => {
    const from = peakText(
      before.find((item) => String(item.playlist) === playlist),
      t,
      rank,
    );
    const to = peakText(
      after.find((item) => String(item.playlist) === playlist),
      t,
      rank,
    );
    return from === to ? [] : [`${playlist}: ${from} → ${to}`];
  });
}

/**
 * Un cambio del staff en palabras: el título y, debajo, qué había antes y qué hay ahora. Lee el
 * `details` que guarda la base de datos sin fiarse de su forma.
 */
export function describePlayerLog(
  entry: PlayerAdminLogEntry,
  t: Translate,
  rank: (rank: string) => string,
  status: (status: string) => string,
  date: (iso: string) => string,
): { title: string; lines: string[] } {
  const { details } = entry;
  const before = (details.before ?? {}) as Record<string, unknown>;
  const after = (details.after ?? {}) as Record<string, unknown>;

  if (entry.action === "ranks") {
    return {
      title: t(details.verified === true ? "log.ranks_verified" : "log.ranks"),
      lines: rankLines(details, t, rank),
    };
  }
  if (entry.action === "review") {
    const label = (value: unknown) => (typeof value === "string" ? status(value) : status("none"));
    return {
      title: t("log.review", { before: label(details.before), after: label(details.after) }),
      lines: typeof details.reason === "string" ? [details.reason] : [],
    };
  }
  if (entry.action === "ban") {
    return {
      title: t("log.ban", {
        until:
          typeof details.ends_at === "string"
            ? t("ban_until", { date: date(details.ends_at) })
            : t("ban_until_lifted"),
      }),
      lines: typeof details.reason === "string" ? [details.reason] : [],
    };
  }
  if (entry.action === "unban") return { title: t("log.unban"), lines: [] };
  const lines: string[] = [];
  if (before.display_name !== after.display_name) {
    lines.push(
      t("log.name", { before: text(before.display_name, t), after: text(after.display_name, t) }),
    );
  }
  if (before.tracker_url !== after.tracker_url) {
    lines.push(
      t("log.tracker", { before: text(before.tracker_url, t), after: text(after.tracker_url, t) }),
    );
  }
  return { title: t("log.profile"), lines };
}
