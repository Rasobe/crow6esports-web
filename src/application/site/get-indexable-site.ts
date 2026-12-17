import type { Article } from "@/domain/news/article";
import type { ArticleRepository } from "@/domain/news/article.repository";
import type { ClubMatchRepository } from "@/domain/matches/club-match.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { getAllArticles } from "@/application/news/get-articles";
import { getMatchSchedule } from "@/application/matches/get-matches";
import { listPredictionEvents } from "@/application/pickem/prediction-events";

export interface IndexableSiteSources {
  articles: ArticleRepository;
  matches: ClubMatchRepository;
  /** Función: sin base de datos el contenedor falla al pedirlo, y eso no debe tumbar el resto. */
  pickem: () => PickemRepository;
}

export interface IndexableSiteRoutes {
  /** Páginas live con sus subpáginas indexables. */
  live: readonly string[];
  matches: string;
  players: string;
  tournaments: string;
  pickem: string;
}

export interface IndexableSite {
  routes: string[];
  /** Cada evento de predicciones del público, con su página. */
  predictionEvents: { route: string; name: string }[];
  articles: Article[];
}

/**
 * Lo que la web ofrece a buscadores y asistentes (sitemap y llms.txt), sin las páginas en
 * noindex:
 * - Partidos solo si hay alguno: vacía es un aviso.
 * - Jugadores lleva noindex como los perfiles: está en el menú pero no se ofrece.
 * - Torneos tampoco: está vacía mientras todos sean privados.
 * Sin base de datos sigue saliendo todo lo demás, sin las páginas de cada evento.
 */
export async function getIndexableSite(
  sources: IndexableSiteSources,
  routes: IndexableSiteRoutes,
): Promise<IndexableSite> {
  const [articles, { upcoming, results }, predictionEvents] = await Promise.all([
    getAllArticles(sources.articles),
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
  ]);
  const hasMatches = upcoming.length + results.length > 0;
  return {
    routes: routes.live.filter(
      (route) =>
        (hasMatches || route !== routes.matches) &&
        route !== routes.players &&
        route !== routes.tournaments,
    ),
    predictionEvents,
    articles,
  };
}
