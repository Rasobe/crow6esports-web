import { getAllArticles } from "@/application/news/get-articles";
import { getTournamentPage, listPublicTournaments } from "@/application/tournaments/tournaments";
import {
  announcementKey,
  articlesToAnnounce,
  tournamentsToAnnounce,
  type AnnouncementLog,
  type PublicAnnouncement,
  type PublicAnnouncer,
} from "@/domain/announcements/public-announcement";
import type { ArticleRepository } from "@/domain/news/article.repository";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";

export interface PublicAnnouncementDeps {
  tournaments: TournamentDirectory;
  articles: ArticleRepository;
  log: AnnouncementLog;
  /** Null sin webhook: no se anuncia nada. */
  announcer: PublicAnnouncer | null;
  message: (announcement: PublicAnnouncement) => string;
}

/** Lo que toca anunciar ahora, en el orden en que sale: torneos primero, noticias después. */
async function dueAnnouncements(
  deps: Pick<PublicAnnouncementDeps, "tournaments" | "articles">,
  now: Date,
): Promise<PublicAnnouncement[]> {
  const [tournaments, articles] = await Promise.all([
    listPublicTournaments(deps.tournaments),
    getAllArticles(deps.articles),
  ]);
  const { open, finished } = tournamentsToAnnounce(tournaments, now);
  const podiums = await Promise.all(
    finished.map(async (tournament): Promise<PublicAnnouncement | null> => {
      const page = await getTournamentPage(deps.tournaments, tournament.slug);
      const podium = page?.podium.map(({ entry }) => entry.name) ?? [];
      return podium.length > 0 ? { kind: "podium", tournament, podium } : null;
    }),
  );
  return [
    ...open.map((tournament): PublicAnnouncement => ({ kind: "registration_open", tournament })),
    ...podiums.filter((item) => item !== null),
    ...articlesToAnnounce(articles, now)
      .toReversed()
      .map((article): PublicAnnouncement => ({ kind: "article", article })),
  ];
}

/**
 * Publica en el canal público de Discord lo nuevo: torneos con la inscripción abierta, podios y
 * noticias. Cada cosa sale una sola vez gracias al registro, aunque la tarea corra cada 15 minutos.
 */
export async function announcePublicNews(
  deps: PublicAnnouncementDeps,
  now: Date,
): Promise<{ announced: string[] }> {
  const { announcer } = deps;
  if (!announcer) return { announced: [] };
  const announced: string[] = [];
  for (const announcement of await dueAnnouncements(deps, now)) {
    const key = announcementKey(announcement);
    if (!(await deps.log.claim(key))) continue;
    await announcer.publish(deps.message(announcement));
    announced.push(key);
  }
  return { announced };
}
