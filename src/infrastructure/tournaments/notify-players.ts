import { ROUTES } from "@config/routes";
import { sendPlayerNotices } from "@/application/tournaments/player-notices";
import type { NotificationLinks } from "@/application/tournaments/tournament-notifications";
import type { NotificationOutbox } from "@/domain/players/notification";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { Tournament } from "@/domain/tournaments/tournament";

interface NotifyDeps {
  getRepository: () => TournamentAdminRepository;
  getOutbox: () => NotificationOutbox;
}

/** Rutas sin idioma: la campana las pone en el de quien la abre. */
export const NOTIFICATION_LINKS: NotificationLinks = {
  tournament: (slug) => `${ROUTES.tournaments}/${slug}`,
  match: (slug, number) => `${ROUTES.tournaments}/${slug}/m/${number}`,
  myTournaments: "/account/tournaments",
  account: "/account",
};

/** Deja en la campana lo que toque de un torneo. */
export const createPlayerNoticeSender =
  ({ getRepository, getOutbox }: NotifyDeps) =>
  async (tournament: Tournament, now = new Date()): Promise<number> =>
    sendPlayerNotices(
      { repository: getRepository(), outbox: getOutbox(), links: NOTIFICATION_LINKS },
      tournament,
      now,
    );
