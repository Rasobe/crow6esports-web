import { findTranslation, type Article } from "@/domain/news/article";
import type { PublicEntry } from "@/domain/tournaments/entry";
import { isRegistrationOpen } from "@/domain/tournaments/registration";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";

/** Lo que se anuncia en el canal público de Discord. */
export type PublicAnnouncement =
  | {
      kind: "registration_open";
      tournament: Pick<
        Tournament,
        | "id"
        | "slug"
        | "name"
        | "mode"
        | "format"
        | "startsAt"
        | "secondDayStartsAt"
        | "registrationClosesAt"
      >;
    }
  | {
      kind: "podium";
      tournament: Pick<Tournament, "id" | "slug" | "name">;
      /** Los nombres en orden: campeón, segundo y tercero (los que haya). */
      podium: readonly string[];
    }
  | { kind: "article"; article: Pick<Article, "slug" | "title" | "excerpt" | "locale"> }
  | {
      kind: "on_air";
      tournament: Pick<Tournament, "id" | "slug" | "name">;
      matchId: string;
      /** El número de la serie en el torneo, como en la web. */
      number: number;
      teams: readonly [string, string];
      streamUrl: string;
    };

export interface PublicAnnouncer {
  publish(message: string): Promise<void>;
}

export interface AnnouncementLog {
  /** Apunta el anuncio; false si ya estaba apuntado (ya se publicó). */
  claim(key: string): Promise<boolean>;
}

/**
 * Lo reciente: lo de antes no se anuncia, así el primer despliegue no vuelca en el canal todo lo
 * que ya existía, y un podio o una noticia de hace días ya no es noticia.
 */
export const ANNOUNCEMENT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

/** La clave con la que se apunta cada anuncio: una vez por torneo y fase, o por artículo. */
export function announcementKey(announcement: PublicAnnouncement): string {
  switch (announcement.kind) {
    case "registration_open":
      return `tournament:${announcement.tournament.id}:registration`;
    case "podium":
      return `tournament:${announcement.tournament.id}:podium`;
    case "article":
      return `article:${announcement.article.slug}`;
    case "on_air":
      return `tournament:${announcement.tournament.id}:on-air:${announcement.matchId}`;
  }
}

const isRecent = (date: Date, now: Date) =>
  date.getTime() <= now.getTime() && now.getTime() - date.getTime() <= ANNOUNCEMENT_WINDOW_MS;

/** Los torneos públicos con la inscripción abierta, y los acabados hace poco (para su podio). */
export function tournamentsToAnnounce(tournaments: readonly Tournament[], now: Date) {
  return {
    open: tournaments.filter(
      (tournament) => isRegistrationOpen(tournament, now) && !tournament.isPrivate,
    ),
    finished: tournaments.filter(
      ({ status, isPrivate, finishedAt }) =>
        status === "finished" && !isPrivate && finishedAt && isRecent(new Date(finishedAt), now),
    ),
  };
}

/**
 * Las noticias publicadas hace poco, en español (el idioma del servidor). Una noticia que solo
 * está en inglés también sale: no tiene otra versión.
 */
export function articlesToAnnounce(articles: readonly Article[], now: Date): Article[] {
  return articles.filter(
    (article) =>
      isRecent(article.date, now) &&
      (article.locale === "es" || !findTranslation(article, articles)),
  );
}

type OnAirTournament = Pick<
  Tournament,
  "id" | "slug" | "name" | "isPrivate" | "status" | "streamUrl"
>;

/**
 * El aviso de que una serie sale en antena; null si no toca: torneo privado o sin directo, o serie
 * sin sus dos equipos.
 */
export function onAirAnnouncement(
  tournament: OnAirTournament,
  match: Pick<TournamentMatch, "id" | "teamAId" | "teamBId">,
  number: number,
  entries: readonly Pick<PublicEntry, "id" | "name">[],
): PublicAnnouncement | null {
  const { streamUrl } = tournament;
  if (tournament.isPrivate || tournament.status !== "live" || !streamUrl) return null;
  const nameOf = (id: string | null) => entries.find((entry) => entry.id === id)?.name;
  const a = nameOf(match.teamAId);
  const b = nameOf(match.teamBId);
  if (!a || !b) return null;
  return {
    kind: "on_air",
    tournament: { id: tournament.id, slug: tournament.slug, name: tournament.name },
    matchId: match.id,
    number,
    teams: [a, b],
    streamUrl,
  };
}
