import { randomUUID } from "node:crypto";
import {
  addPickemTeam,
  createPickemEvent,
  generatePickemBracket,
  recordSeriesResult,
  setPickemEventStatus,
} from "@/application/pickem/pickem-admin";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import { createSupabasePickemRepository } from "@/infrastructure/pickem/pickem.supabase-repository";
import { serviceClient, unique } from "./supabase";

export const pickemRepository = () => createSupabasePickemRepository(serviceClient());

export interface OpenEvent {
  event: PickemEvent;
  teams: PickemTeam[];
  /** Las series de la primera ronda, que ya tienen sus dos equipos. */
  firstRound: PickemSeries[];
}

/** Un evento de 4 equipos con su cuadro, abierto a predicciones como lo dejaría un admin. */
export async function createOpenEvent(): Promise<OpenEvent> {
  const repository = pickemRepository();
  const today = new Date().toISOString().slice(0, 10);
  const draft = await createPickemEvent(repository, {
    slug: `e2e-${randomUUID().slice(0, 8)}`,
    name: unique("Major E2E"),
    startsOn: today,
    endsOn: today,
    format: "single_elim",
    season: 2027,
  });
  if (!draft) throw new Error("The prediction event could not be created");

  const names = ["Nebula", "Halcones", "Turbo Kings", "Aerial Club"].map(unique);
  for (const [index, name] of names.entries()) {
    const added = await addPickemTeam(repository, {
      eventId: draft.id,
      name,
      logoUrl: null,
      region: "EU",
      seed: index + 1,
      players: ["Uno", "Dos", "Tres"],
      tag: null,
    });
    if (!added.ok) throw new Error(`The team could not be added: ${added.error}`);
  }
  const bracket = await generatePickemBracket(repository, draft, () => randomUUID());
  if (!bracket.ok) throw new Error(`The bracket could not be generated: ${bracket.error}`);
  await setPickemEventStatus(repository, draft.id, "open");

  const [teams, series] = await Promise.all([
    repository.listTeams(draft.id),
    repository.listSeries(draft.id),
  ]);
  const firstRound = series
    .filter((item) => item.teamAId && item.teamBId)
    .toSorted((a, b) => a.position - b.position);
  return { event: { ...draft, status: "open" }, teams, firstRound };
}

/** El admin pone el resultado: la serie se cierra y suma los puntos de quien acertó. */
export async function recordResult(series: PickemSeries, scoreA: number, scoreB: number) {
  const repository = pickemRepository();
  await setPickemEventStatus(repository, series.eventId, "live");
  const result = await recordSeriesResult(repository, series.id, { scoreA, scoreB });
  if (!result.ok) throw new Error(`The result could not be recorded: ${result.error}`);
}
