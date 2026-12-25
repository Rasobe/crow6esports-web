import type { PublicEntry } from "@/domain/tournaments/entry";
import { forfeitScore, forfeitWinner, isPlayable } from "@/domain/tournaments/match-check-in";
import { reportsOf, reportVerdict } from "@/domain/tournaments/match-report";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Tournament } from "@/domain/tournaments/tournament";
import { changeMatches, settleMatch } from "./change-matches";
import { disqualifiedIds, hasDisqualifiedMatch, settleDisqualified } from "./disqualify";
import { settleReported, type ReportError } from "./match-reports";

/**
 * Da el partido al equipo presente si el rival no ha hecho el check-in a tiempo. En antena no: se
 * puede estar jugando sin que alguien pulsara "Estamos listos", y lo decide un admin.
 */
async function settleForfeit(
  repository: TournamentAdminRepository,
  tournament: Tournament,
  matchId: string,
  now: Date,
): Promise<boolean> {
  const result = await changeMatches<ReportError>(repository, tournament.id, async (matches) => {
    const match = matches.find((item) => item.id === matchId);
    const winner = match && forfeitWinner(match, tournament.courtesyMinutes, now);
    if (!match || !winner) return { ok: false, error: "match_closed" };
    if ((await repository.findOnAirMatch(tournament.id)) === matchId) {
      return { ok: false, error: "match_closed" };
    }
    return settleMatch(matches, matchId, forfeitScore(match, winner), {
      isForfeit: true,
      startsAt: tournament.startsAt,
      now,
    });
  });
  return result.ok;
}

/** Lo que hace falta de una página del torneo, la pública o la del panel. */
export interface DuePage {
  tournament: Tournament;
  matches: readonly TournamentMatch[];
  entries: readonly Pick<PublicEntry, "id" | "disqualifiedAt">[];
}

/**
 * Cierra los partidos a los que se les ha pasado un plazo: el check-in de un equipo o la respuesta
 * a un resultado. También los de los descalificados que acaban de tener rival. Se mira al abrir
 * cualquier página del torneo, antes de cada acción y cada 15 minutos (`/api/cron/tick`).
 * True si ha cambiado algo y hay que volver a leer los partidos.
 */
export async function settleDueMatches(
  repository: TournamentAdminRepository,
  { tournament, matches, entries }: DuePage,
  now: Date,
): Promise<boolean> {
  const open = matches.filter(isPlayable);
  if (tournament.status !== "live" || open.length === 0) return false;
  let hasChanged = false;
  const out = disqualifiedIds(entries);
  if (hasDisqualifiedMatch(open, out)) {
    hasChanged = (await settleDisqualified(repository, tournament, out, now)).ok;
  }
  const reports = await repository.listReports(tournament.id);
  for (const match of open) {
    const verdict = reportVerdict(reportsOf(reports, match.id), now);
    if (verdict.kind === "settled") {
      const result = await settleReported(repository, tournament, match.id, now);
      hasChanged ||= result.ok && result.outcome === "settled";
    } else if (
      // Con un resultado puesto ya se ha jugado
      verdict.kind === "none" &&
      forfeitWinner(match, tournament.courtesyMinutes, now)
    ) {
      hasChanged = (await settleForfeit(repository, tournament, match.id, now)) || hasChanged;
    }
  }
  return hasChanged;
}
