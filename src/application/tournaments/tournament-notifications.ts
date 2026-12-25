import type { AdminCall } from "@/domain/tournaments/admin-call";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import { seriesScore } from "@/domain/tournaments/match-report";
import type { PlayerNotice } from "@/domain/tournaments/player-notice";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { NotificationData, TournamentNotification } from "@/domain/players/notification";

/** Rutas sin idioma; las pone quien conoce el enrutado. */
export interface NotificationLinks {
  tournament: (slug: string) => string;
  match: (slug: string, number: number) => string;
  /** "Mis torneos": el enlace de un torneo privado lleva su código y no se guarda. */
  myTournaments: string;
  /** Donde el jugador edita su perfil y sus rangos. */
  account: string;
}

interface Context {
  tournament: Tournament;
  entries: readonly Pick<TournamentEntry, "id" | "name">[];
  numbers: ReadonlyMap<string, number>;
}

const nameOf = ({ entries }: Context, id: string | null) =>
  entries.find((entry) => entry.id === id)?.name ?? "?";

const matchData = (context: Context, match: TournamentMatch): NotificationData => ({
  tournament: context.tournament.name,
  match: context.numbers.get(match.id),
  teams: `${nameOf(context, match.teamAId)} vs ${nameOf(context, match.teamBId)}`,
});

function matchLink(context: Context, match: TournamentMatch, links: NotificationLinks) {
  const number = context.numbers.get(match.id);
  if (context.tournament.isPrivate || number === undefined) return links.myTournaments;
  return links.match(context.tournament.slug, number);
}

/** La clave lleva el torneo: la de los avisos de Discord solo es única dentro de él. */
const keyOf = (tournament: Tournament, key: string) => `${tournament.id}:${key}`;

/** El mismo aviso que va a Discord, para la campana de la web. */
export function toTournamentNotification(
  notice: PlayerNotice,
  context: Context,
  links: NotificationLinks,
): TournamentNotification {
  const { tournament } = context;
  const base = { key: keyOf(tournament, notice.key), entryIds: notice.entryIds };
  switch (notice.kind) {
    case "check_in_open":
      return {
        ...base,
        kind: notice.kind,
        data: { tournament: tournament.name },
        linkPath: tournament.isPrivate ? links.myTournaments : links.tournament(tournament.slug),
      };
    case "match_ready":
      return {
        ...base,
        kind: notice.kind,
        data: matchData(context, notice.match),
        linkPath: matchLink(context, notice.match, links),
      };
    case "second_day":
      return {
        ...base,
        kind: notice.kind,
        data: {
          ...matchData(context, notice.match),
          startsAt: notice.match.startsAt ?? undefined,
        },
        linkPath: matchLink(context, notice.match, links),
      };
    case "result_reported": {
      const { scoreA, scoreB } = seriesScore(notice.report.games);
      return {
        ...base,
        kind: notice.kind,
        data: {
          ...matchData(context, notice.match),
          reporter: `${nameOf(context, notice.reporterId)} (${scoreA}-${scoreB})`,
          until: notice.until.toISOString(),
        },
        linkPath: matchLink(context, notice.match, links),
      };
    }
  }
}

/** Un admin ha cogido la llamada: lo sabe todo el equipo que llamó. */
export function callTakenNotification(
  call: Pick<AdminCall, "id" | "matchId" | "entryId">,
  context: Context & { matches: readonly TournamentMatch[] },
  links: NotificationLinks,
): TournamentNotification | null {
  const match = context.matches.find(({ id }) => id === call.matchId);
  if (!match) return null;
  return {
    key: keyOf(context.tournament, `call_taken:${call.id}`),
    kind: "call_taken",
    entryIds: [call.entryId],
    data: matchData(context, match),
    linkPath: matchLink(context, match, links),
  };
}
