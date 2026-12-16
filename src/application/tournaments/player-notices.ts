import { numberMatches } from "@/domain/tournaments/match-number";
import { dueNotices } from "@/domain/tournaments/player-notice";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { NotificationOutbox } from "@/domain/players/notification";
import { toTournamentNotification, type NotificationLinks } from "./tournament-notifications";

export interface PlayerNoticeDeps {
  repository: TournamentAdminRepository;
  outbox: NotificationOutbox;
  links: NotificationLinks;
}

/**
 * Deja en la campana de la web los avisos que tocan. La base de datos no repite uno que la misma
 * persona ya tenga, así que se puede llamar tras cada cambio. Devuelve cuántos tocaban.
 */
export async function sendPlayerNotices(
  { repository, outbox, links }: PlayerNoticeDeps,
  tournament: Tournament,
  now: Date,
): Promise<number> {
  if (tournament.status !== "check_in" && tournament.status !== "live") return 0;
  const entries = await repository.listEntries(tournament);
  const matches = tournament.status === "live" ? await repository.listMatches(tournament.id) : [];
  const reports = matches.length > 0 ? await repository.listReports(tournament.id) : [];
  const notices = dueNotices({ tournament, entries, matches, reports }, now);
  if (notices.length === 0) return 0;

  const context = { tournament, entries, numbers: numberMatches(matches) };
  await outbox.deliver(
    tournament.id,
    notices.map((notice) => toTournamentNotification(notice, context, links)),
  );
  return notices.length;
}
