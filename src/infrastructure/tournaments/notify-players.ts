import { siteConfig } from "@config/site";
import { sendPlayerNotices } from "@/application/tournaments/player-notices";
import type { NoticeLedger, PlayerNotifier } from "@/domain/tournaments/player-notice";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import { playerMessage } from "./player-messages";

interface NotifyDeps {
  getRepository: () => TournamentAdminRepository;
  getLedger: () => NoticeLedger;
  /** Null sin DISCORD_TOURNAMENT_WEBHOOK_URL: no se avisa a nadie. */
  getNotifier: () => PlayerNotifier | null;
}

/** Envía lo que toque de un torneo. Los enlaces van siempre a la web pública. */
export const createPlayerNoticeSender =
  ({ getRepository, getLedger, getNotifier }: NotifyDeps) =>
  async (tournament: Tournament, now = new Date()): Promise<number> => {
    const notifier = getNotifier();
    if (!notifier) return 0;
    return sendPlayerNotices(
      {
        repository: getRepository(),
        ledger: getLedger(),
        notifier,
        render: (notice, context) => playerMessage(notice, context, siteConfig.url),
      },
      tournament,
      now,
    );
  };
