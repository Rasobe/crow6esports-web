import type { Article } from "@/domain/news/article";
import type { ArticleRepository } from "@/domain/news/article.repository";
import type { ClubMatchRepository } from "@/domain/matches/club-match.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import { getAllArticles } from "@/application/news/get-articles";
import { getMatchSchedule } from "@/application/matches/get-matches";
import { listPredictionEvents } from "@/application/pickem/prediction-events";
import { listPublicTournaments } from "@/application/tournaments/tournaments";

export interface IndexableSiteSources {
  articles: ArticleRepository;
  guides: ArticleRepository;
  matches: ClubMatchRepository;
  /** Función: sin base de datos el contenedor falla al pedirlo, y eso no debe tumbar el resto. */
  pickem: () => PickemRepository;
  tournaments: () => TournamentDirectory;
}

export interface IndexableSiteRoutes {
  /** Páginas live con sus subpáginas indexables. */
  live: readonly string[];
  matches: string;
  players: string;
  guides: string;
  tournaments: string;
  /** El palmarés: solo con algún torneo acabado. */
  hallOfFame: string;
  pickem: string;
  /** Páginas de promoción: cada una sale con su torneo, cuando es público. */
  promos?: readonly { slug: string; route: string }[];
}

export interface IndexableSite {
  routes: string[];
  /** Cada evento de predicciones del público, con su página. */
  predictionEvents: { route: string; name: string }[];
  /** Cada torneo público (sin borradores ni privados), con su página. */
  tournaments: (Pick<Tournament, "name" | "mode" | "format" | "startsAt"> & { route: string })[];
  articles: Article[];
  guides: Article[];
}

/**
 * Lo que la web ofrece a buscadores y asistentes (sitemap y llms.txt), sin las páginas en
 * noindex:
 * - Partidos solo si hay alguno: vacía es un aviso.
 * - Jugadores lleva noindex como los perfiles: está en el menú pero no se ofrece.
 * - Guías no tiene listado: solo salen las guías, cada una con su página.
 * - Torneos solo si hay alguno público: si no, la página está vacía y en noindex.
 * Sin base de datos sigue saliendo todo lo demás, sin las páginas de cada evento ni torneo.
 */
export async function getIndexableSite(
  sources: IndexableSiteSources,
  routes: IndexableSiteRoutes,
): Promise<IndexableSite> {
  const [articles, guides, { upcoming, results }, predictionEvents, publicTournaments] =
    await Promise.all([
      getAllArticles(sources.articles),
      getAllArticles(sources.guides),
      getMatchSchedule(sources.matches),
      Promise.resolve()
        .then(() => listPredictionEvents(sources.pickem()))
        .then(({ live, open, finished }) =>
          [...live, ...open, ...finished].map((event) => ({
            route: `${routes.pickem}/${event.slug}`,
            name: event.name,
          })),
        )
        .catch(() => []),
      Promise.resolve()
        .then(() => listPublicTournaments(sources.tournaments()))
        .catch(() => []),
    ]);
  const hasMatches = upcoming.length + results.length > 0;
  const tournaments = publicTournaments.map(({ slug, name, mode, format, startsAt }) => ({
    route: `${routes.tournaments}/${slug}`,
    name,
    mode,
    format,
    startsAt,
  }));
  const hasChampions = publicTournaments.some(({ status }) => status === "finished");
  return {
    routes: [
      ...routes.live.filter(
        (route) =>
          (hasMatches || route !== routes.matches) &&
          route !== routes.players &&
          route !== routes.guides &&
          (tournaments.length > 0 || route !== routes.tournaments),
      ),
      ...(hasChampions ? [routes.hallOfFame] : []),
      ...(routes.promos ?? [])
        .filter((promo) => publicTournaments.some(({ slug }) => slug === promo.slug))
        .map(({ route }) => route),
    ],
    predictionEvents,
    tournaments,
    articles,
    guides,
  };
}
