import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import {
  checkTeamImport,
  teamAverageMmr,
  type ImportedTeam,
  type RawTeamRow,
  type TeamRowError,
} from "@/domain/pickem/team-import";
import { latestLogoByName } from "@/domain/pickem/team-logo";

export interface PreviewTeam extends ImportedTeam {
  seed: number;
  averageMmr: number;
}

export type TeamImportPreview =
  { ok: true; teams: PreviewTeam[] } | { ok: false; errors: TeamRowError[] };

/** Lo que se guardaría, en orden de seed, o los errores de la hoja. No guarda nada. */
export function previewTeamImport(rows: readonly RawTeamRow[]): TeamImportPreview {
  const checked = checkTeamImport(rows);
  if (!checked.ok) return checked;
  return {
    ok: true,
    teams: checked.teams.map((team, index) => ({
      ...team,
      seed: index + 1,
      averageMmr: teamAverageMmr(team) ?? 0,
    })),
  };
}

export type TeamsLock = "teams_not_draft" | "bracket_exists";

/** Los equipos solo se sustituyen en borrador y antes de que haya cuadro. */
export async function teamsLock(
  repository: PickemRepository,
  event: PickemEvent,
): Promise<TeamsLock | null> {
  if (event.status !== "draft") return "teams_not_draft";
  return (await repository.listSeries(event.id)).length > 0 ? "bracket_exists" : null;
}

/** Los grupos apuntan a los equipos que se van: se vacían y se reparten de nuevo. */
async function clearGroups(stages: PickemStageRepository, eventId: string) {
  const groups = await stages.listGroups(eventId);
  for (const stageId of new Set(groups.map((group) => group.stageId))) {
    await stages.replaceGroups(stageId, []);
  }
}

export type TeamSheetImport =
  { ok: true; count: number } | { ok: false; error: TeamsLock | "invalid_sheet" };

/**
 * Sustituye los equipos del evento por los de la hoja, con los seeds por MMR medio. Si ya había
 * grupos repartidos se vacían: en borrador nadie ha podido pronosticarlos todavía.
 */
export async function importTeamSheet(
  repository: PickemRepository,
  stages: PickemStageRepository,
  event: PickemEvent,
  rows: readonly RawTeamRow[],
): Promise<TeamSheetImport> {
  const lock = await teamsLock(repository, event);
  if (lock) return { ok: false, error: lock };
  const preview = previewTeamImport(rows);
  if (!preview.ok) return { ok: false, error: "invalid_sheet" };

  // Un club que ya tuvo logo en otro evento lo recupera si la hoja no trae uno
  const logos = latestLogoByName(await repository.listTeamLogos());
  await clearGroups(stages, event.id);
  await repository.replaceTeams(
    event.id,
    preview.teams.map(({ name, tag, region, logoUrl, players, playerMmr, seed }) => ({
      eventId: event.id,
      name,
      tag,
      region,
      logoUrl: logoUrl ?? logos.get(name.toLowerCase()) ?? null,
      players,
      playerMmr,
      seed,
    })),
  );
  return { ok: true, count: preview.teams.length };
}
