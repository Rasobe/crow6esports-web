import type { TournamentEntry } from "@/domain/tournaments/entry";
import { numberMatches } from "@/domain/tournaments/match-number";
import {
  dueNotices,
  type NoticeLedger,
  type PlayerNotice,
  type PlayerNotifier,
} from "@/domain/tournaments/player-notice";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { NotificationOutbox } from "@/domain/players/notification";
import { toTournamentNotification, type NotificationLinks } from "./tournament-notifications";

/** Lo que hace falta para escribir un aviso. */
export interface NoticeContext {
  tournament: Tournament;
  entries: readonly TournamentEntry[];
  /** Número del partido, por id. */
  numbers: ReadonlyMap<string, number>;
}

export interface PlayerNoticeDeps {
  repository: TournamentAdminRepository;
  ledger: NoticeLedger;
  /** Null sin canal de Discord: los avisos quedan solo en la web. */
  notifier: PlayerNotifier | null;
  render: (notice: PlayerNotice, context: NoticeContext) => string;
  outbox: NotificationOutbox;
  links: NotificationLinks;
}

/**
 * Deja en la web los avisos que tocan y, además, avisa en Discord de los que no se han avisado
 * ya. Sin jugadores con Discord (equipos de prueba) no hay a quién mencionar y no se envía.
 * Devuelve cuántos ha enviado a Discord.
 */
export async function sendPlayerNotices(
  { repository, ledger, notifier, render, outbox, links }: PlayerNoticeDeps,
  tournament: Tournament,
  now: Date,
): Promise<number> {
  if (tournament.status !== "check_in" && tournament.status !== "live") return 0;
  const entries = await repository.listEntries(tournament);
  const matches = tournament.status === "live" ? await repository.listMatches(tournament.id) : [];
  const reports = matches.length > 0 ? await repository.listReports(tournament.id) : [];
  const notices = dueNotices({ tournament, entries, matches, reports }, now);
  if (notices.length === 0) return 0;

  const context: NoticeContext = { tournament, entries, numbers: numberMatches(matches) };
  // La web no depende de Discord: si falla, Discord sigue, y al revés
  await outbox
    .deliver(
      tournament.id,
      notices.map((notice) => toTournamentNotification(notice, context, links)),
    )
    .catch((error: unknown) => console.error("Web notifications could not be delivered", error));
  if (!notifier) return 0;

  const discord = await ledger.discordIds(tournament.id);
  let sent = 0;
  for (const notice of notices) {
    const userIds = notice.entryIds.flatMap((id) => discord.get(id) ?? []);
    if (userIds.length === 0 || !(await ledger.claim(tournament.id, notice.key))) continue;
    try {
      await notifier.publish(render(notice, context), userIds);
      sent++;
    } catch (error) {
      // Se suelta para que lo intente la siguiente vuelta; los demás avisos siguen
      console.error(`The player notice ${notice.key} failed`, error);
      await ledger.release(tournament.id, notice.key).catch(() => undefined);
    }
  }
  return sent;
}
