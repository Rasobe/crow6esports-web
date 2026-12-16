import { ROUTES } from "@config/routes";
import { siteConfig } from "@config/site";
import { sendPlayerNotices } from "@/application/tournaments/player-notices";
import type { NotificationLinks } from "@/application/tournaments/tournament-notifications";
import type { NotificationOutbox } from "@/domain/players/notification";
import type { NoticeLedger, PlayerNotifier } from "@/domain/tournaments/player-notice";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import { playerMessage } from "./player-messages";

interface NotifyDeps {
  getRepository: () => TournamentAdminRepository;
  getLedger: () => NoticeLedger;
  /** Null sin DISCORD_TOURNAMENT_WEBHOOK_URL: no se avisa a nadie. */
  getNotifier: () => PlayerNotifier | null;
  getOutbox: () => NotificationOutbox;
}

/** Rutas sin idioma: la campana las pone en el de quien la abre. */
export const NOTIFICATION_LINKS: NotificationLinks = {
  tournament: (slug) => `${ROUTES.tournaments}/${slug}`,
  match: (slug, number) => `${ROUTES.tournaments}/${slug}/m/${number}`,
  myTournaments: "/account/tournaments",
};

/** Envía lo que toque de un torneo. Los enlaces van siempre a la web pública. */
export const createPlayerNoticeSender =
  ({ getRepository, getLedger, getNotifier, getOutbox }: NotifyDeps) =>
  async (tournament: Tournament, now = new Date()): Promise<number> =>
    sendPlayerNotices(
      {
        repository: getRepository(),
        ledger: getLedger(),
        notifier: getNotifier(),
        render: (notice, context) => playerMessage(notice, context, siteConfig.url),
        outbox: getOutbox(),
        links: NOTIFICATION_LINKS,
      },
      tournament,
      now,
    );
