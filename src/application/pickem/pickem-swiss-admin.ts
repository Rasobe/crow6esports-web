import { buildBracket } from "@/domain/brackets/bracket-builder";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import {
  bracketSeries,
  swissSeries,
  type BestOf,
  type PickemSeries,
} from "@/domain/pickem/pickem-series";
import type { PickemStage, SwissRules } from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import {
  buildSwissRound,
  isValidSwissPairing,
  lastSwissRound,
  pairSwissRound,
  swissQualified,
  swissRoundBlocker,
  swissStandings,
  type SwissRecord,
  type SwissRoundError,
} from "@/domain/brackets/swiss";
import { DEFAULT_BEST_OF } from "./pickem-admin";

/** Las rondas del suizo empiezan en Bo5, como en las RLCS; se cambia serie a serie. */
export const SWISS_BEST_OF: BestOf = 5;

export interface SwissDetail {
  stage: PickemStage;
  rules: SwissRules;
  standings: SwissRecord[];
  round: number;
  /** Por qué no se puede generar la siguiente ronda; null si se puede. */
  blocker: SwissRoundError | null;
  /** La ronda en juego tiene a cada equipo vivo una sola vez (tras corregir cruces a mano). */
  pairingOk: boolean;
  finished: boolean;
}

const swissStageOf = (stages: readonly PickemStage[]) =>
  stages.find((stage) => stage.kind === "swiss" && stage.swiss) ?? null;

/** Balances calculados solo con las rondas anteriores a `round`. */
const standingsBefore = (
  teams: readonly PickemTeam[],
  series: readonly PickemSeries[],
  rules: SwissRules,
  round: number,
) =>
  swissStandings(
    teams,
    series.filter((item) => item.round < round),
    rules,
  );

/** Estado del suizo para el panel. Null si el evento no tiene fase suiza. */
export function describeSwiss(
  stages: readonly PickemStage[],
  teams: readonly PickemTeam[],
  allSeries: readonly PickemSeries[],
): SwissDetail | null {
  const stage = swissStageOf(stages);
  if (!stage?.swiss) return null;
  const rules = stage.swiss;
  const series = swissSeries(allSeries);
  const standings = swissStandings(teams, series, rules);
  const round = lastSwissRound(series);
  const current = series
    .filter((item) => item.round === round)
    .map((item) => [item.teamAId ?? "", item.teamBId ?? ""] as [string, string]);
  const blocker = swissRoundBlocker(series, standings);
  return {
    stage,
    rules,
    standings,
    round,
    blocker,
    pairingOk:
      round === 0 || isValidSwissPairing(current, standingsBefore(teams, series, rules, round)),
    finished: round > 0 && blocker === "swiss_finished",
  };
}

async function loadSwiss(
  repository: PickemRepository,
  stages: PickemStageRepository,
  event: PickemEvent,
) {
  const [list, teams, series] = await Promise.all([
    stages.listStages(event.id),
    repository.listTeams(event.id),
    repository.listSeries(event.id),
  ]);
  return { teams, series, detail: describeSwiss(list, teams, series) };
}

export type SwissRulesChange =
  { ok: true } | { ok: false; error: "no_swiss_stage" | "event_not_draft" | "swiss_started" };

/** Victorias para pasar y derrotas para caer. Solo en borrador y antes de la primera ronda. */
export async function setSwissRules(
  repository: PickemRepository,
  stages: PickemStageRepository,
  event: PickemEvent,
  rules: SwissRules,
): Promise<SwissRulesChange> {
  if (event.status !== "draft") return { ok: false, error: "event_not_draft" };
  const { detail } = await loadSwiss(repository, stages, event);
  if (!detail) return { ok: false, error: "no_swiss_stage" };
  if (detail.round > 0) return { ok: false, error: "swiss_started" };
  await stages.updateSwissRules(detail.stage.id, rules);
  return { ok: true };
}

export type SwissRoundCreation =
  | { ok: true; round: number; seriesCount: number }
  | {
      ok: false;
      error: "no_swiss_stage" | "event_finished" | "swiss_pairing_failed" | SwissRoundError;
    };

/**
 * Empareja la siguiente ronda (mismo balance, mejor seed contra peor, sin revanchas) y crea sus
 * series sin hora. Se pueden corregir después desde el tablero de series.
 */
export async function generateSwissRound(
  repository: PickemRepository,
  stages: PickemStageRepository,
  event: PickemEvent,
  createId: () => string,
): Promise<SwissRoundCreation> {
  if (event.status === "finished") return { ok: false, error: "event_finished" };
  const { detail } = await loadSwiss(repository, stages, event);
  if (!detail) return { ok: false, error: "no_swiss_stage" };
  if (detail.blocker) return { ok: false, error: detail.blocker };
  const pairs = pairSwissRound(detail.standings);
  if (!pairs) return { ok: false, error: "swiss_pairing_failed" };
  const round = detail.round + 1;
  const series = buildSwissRound(event.id, round, pairs, { bestOf: SWISS_BEST_OF, createId });
  await repository.addStageSeries(detail.stage.id, series);
  return { ok: true, round, seriesCount: series.length };
}

export type SwissPlayoffsCreation =
  | { ok: true; seriesCount: number }
  | {
      ok: false;
      error:
        | "no_swiss_stage"
        | "swiss_unfinished"
        | "invalid_swiss_order"
        | "not_enough_teams"
        | "results_exist";
    };

/**
 * Monta los playoffs con los clasificados del suizo en el orden dado (seed 1 el primero). Se puede
 * rehacer mientras ninguna serie de playoffs se haya jugado; el suizo no se toca.
 */
export async function createPlayoffsFromSwiss(
  repository: PickemRepository,
  stages: PickemStageRepository,
  event: PickemEvent,
  order: readonly string[],
  createId: () => string,
): Promise<SwissPlayoffsCreation> {
  const [list, teams, series] = await Promise.all([
    stages.listStages(event.id),
    repository.listTeams(event.id),
    repository.listSeries(event.id),
  ]);
  const detail = describeSwiss(list, teams, series);
  const bracketStage = list.findLast((stage) => stage.kind === "bracket");
  if (!detail || !bracketStage?.bracketFormat) return { ok: false, error: "no_swiss_stage" };
  if (!detail.finished) return { ok: false, error: "swiss_unfinished" };

  const qualified = swissQualified(detail.standings).map((record) => record.teamId);
  const sameTeams =
    order.length === qualified.length &&
    new Set(order).size === order.length &&
    order.every((id) => qualified.includes(id));
  if (!sameTeams) return { ok: false, error: "invalid_swiss_order" };
  const minTeams = bracketStage.bracketFormat === "double_elim" ? 4 : 2;
  if (order.length < minTeams) return { ok: false, error: "not_enough_teams" };
  if (bracketSeries(series).some((item) => item.status !== "pending")) {
    return { ok: false, error: "results_exist" };
  }

  const bracket = buildBracket(
    event.id,
    order.map((id, index) => ({ id, seed: index + 1 })),
    { format: bracketStage.bracketFormat, bestOf: DEFAULT_BEST_OF, createId },
  );
  await repository.replaceSeries(event.id, bracket);
  return { ok: true, seriesCount: bracket.length };
}
