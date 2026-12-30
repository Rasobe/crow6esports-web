import type { TournamentEntry } from "@/domain/tournaments/entry";
import { isPlayable } from "@/domain/tournaments/match-check-in";
import {
  matchEscalation,
  type EscalationLedger,
  type EscalationReason,
} from "@/domain/tournaments/match-escalation";
import { numberMatches } from "@/domain/tournaments/match-number";
import { reportsOf } from "@/domain/tournaments/match-report";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Tournament } from "@/domain/tournaments/tournament";
import { forecastOpenSeries, type ForecastDeps } from "./forecast-series";
import { settleDueMatches, type DuePage } from "./settle-due-matches";

export interface EscalatedMatch {
  tournament: Tournament;
  entries: TournamentEntry[];
  match: TournamentMatch;
  number: number;
  reason: EscalationReason;
}

export interface TournamentTickDeps {
  repository: TournamentAdminRepository;
  ledger: EscalationLedger;
  notify: (escalated: EscalatedMatch) => Promise<void>;
  /** Sin IA configurada, las series se juegan sin predicción. */
  forecasts?: ForecastDeps;
  /** Lo que haya que hacer con las series que se acaban de cerrar. */
  onSettled?: (before: DuePage, after: SettledTournament) => Promise<unknown>;
}

interface SettledTournament extends DuePage {
  matches: TournamentMatch[];
  entries: TournamentEntry[];
}

export interface TournamentTickReport {
  settled: string[];
  notified: number;
  failed: string[];
}

async function tickTournament(
  { repository, ledger, notify, forecasts, onSettled }: TournamentTickDeps,
  tournament: Tournament,
  now: Date,
) {
  const entries = await repository.listEntries(tournament);
  let matches = await repository.listMatches(tournament.id);
  const hasChanged = await settleDueMatches(repository, { tournament, matches, entries }, now);
  if (hasChanged) {
    const before = { tournament, matches, entries };
    matches = await repository.listMatches(tournament.id);
    await onSettled?.(before, { tournament, matches, entries }).catch((error: unknown) =>
      console.error(`The settled matches of ${tournament.slug} could not be followed up`, error),
    );
  }

  const reports = await repository.listReports(tournament.id);
  const numbers = numberMatches(matches);
  let notified = 0;
  for (const match of matches.filter(isPlayable)) {
    const escalation = matchEscalation(
      match,
      reportsOf(reports, match.id),
      tournament.courtesyMinutes,
      now,
    );
    if (!escalation) continue;
    const { reason } = escalation;
    try {
      // Se apunta antes de avisar: un aviso perdido aún se ve en el panel, uno repetido molesta
      if (!(await ledger.claim(match.id, escalation))) continue;
      await notify({ tournament, entries, match, number: numbers.get(match.id)!, reason });
      notified++;
    } catch (error) {
      // El partido ya sale en el panel: un aviso fallido no puede dejar sin avisar de los demás
      console.error(`The staff notice of match ${match.id} failed`, error);
    }
  }
  if (forecasts) {
    // La predicción es un extra: si la IA falla, el resto del tick sigue y se reintenta en el próximo
    await forecastOpenSeries(forecasts, { tournament, entries, matches }).catch((error: unknown) =>
      console.error(`The series forecasts of ${tournament.slug} failed`, error),
    );
  }
  return { hasChanged, notified };
}

/** Cierra los plazos vencidos aunque nadie abra la web y avisa al staff de lo que no puede cerrar. */
export async function runTournamentTick(
  deps: TournamentTickDeps,
  now: Date,
): Promise<TournamentTickReport> {
  const report: TournamentTickReport = { settled: [], notified: 0, failed: [] };
  const live = (await deps.repository.list()).filter(({ status }) => status === "live");
  for (const tournament of live) {
    try {
      const { hasChanged, notified } = await tickTournament(deps, tournament, now);
      if (hasChanged) report.settled.push(tournament.slug);
      report.notified += notified;
    } catch (error) {
      // Un torneo con problemas no puede dejar sin revisar a los demás
      console.error(`The tick of tournament ${tournament.slug} failed`, error);
      report.failed.push(tournament.slug);
    }
  }
  return report;
}
