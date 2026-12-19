import { getAllArticles } from "@/application/news/get-articles";
import { getTournamentPage, listPublicTournaments } from "@/application/tournaments/tournaments";
import {
  announcementKey,
  articlesToAnnounce,
  onAirAnnouncement,
  tournamentsToAnnounce,
  type AnnouncementLog,
  type PublicAnnouncement,
  type PublicAnnouncer,
} from "@/domain/announcements/public-announcement";
import type { ArticleRepository } from "@/domain/news/article.repository";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import { numberMatches } from "@/domain/tournaments/match-number";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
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
  if (!deps.announcer) return { announced: [] };
  const announced: string[] = [];
  for (const announcement of await dueAnnouncements(deps, now)) {
    if (await publishOnce(deps, announcement)) announced.push(announcementKey(announcement));
  }
  return { announced };
}

/** Lo publica si nadie lo ha publicado antes; false si ya estaba o no hay webhook. */
export async function publishOnce(
  { log, announcer, message }: Pick<PublicAnnouncementDeps, "log" | "announcer" | "message">,
  announcement: PublicAnnouncement,
): Promise<boolean> {
  if (!announcer || !(await log.claim(announcementKey(announcement)))) return false;
  await announcer.publish(message(announcement));
  return true;
}

export type OnAirDeps = Pick<PublicAnnouncementDeps, "log" | "announcer" | "message"> & {
  listMatches: (tournamentId: string) => Promise<TournamentMatch[]>;
  listEntries: () => Promise<TournamentEntry[]>;
};

/**
 * Avisa en el canal público de que una serie sale en antena, con el enlace al directo. Una vez por
 * serie: volver a ponerla en antena tras una pausa no repite el aviso.
 */
export async function announceSeriesOnAir(
  deps: OnAirDeps,
  tournament: Tournament,
  matchId: string,
): Promise<boolean> {
  if (!deps.announcer || tournament.isPrivate || !tournament.streamUrl) return false;
  const [matches, entries] = await Promise.all([
    deps.listMatches(tournament.id),
    deps.listEntries(),
  ]);
  const match = matches.find((item) => item.id === matchId);
  if (!match) return false;
  const number = numberMatches(matches).get(match.id) ?? 0;
  const announcement = onAirAnnouncement(tournament, match, number, entries);
  return announcement ? publishOnce(deps, announcement) : false;
}
