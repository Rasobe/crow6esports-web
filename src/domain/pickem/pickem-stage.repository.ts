import type {
  AiGroupPick,
  GroupZone,
  PickemGroup,
  PickemStage,
  SeedMap,
  SwissRules,
} from "./pickem-stage";

export type NewPickemStage = Omit<PickemStage, "id">;
export type NewPickemGroup = Omit<PickemGroup, "id" | "standings">;

/** Fases y grupos de los eventos del Pick'em. */
export interface PickemStageRepository {
  listStages(eventId: string): Promise<PickemStage[]>;
  createStages(stages: readonly NewPickemStage[]): Promise<void>;
  updateGroupStage(
    stageId: string,
    changes: { startsAt: string | null; zones: GroupZone[] },
  ): Promise<void>;
  saveSeedMap(stageId: string, seedMap: SeedMap): Promise<void>;
  updateSwissRules(stageId: string, rules: SwissRules): Promise<void>;
  /** Grupos de todas las fases del evento, en orden. */
  listGroups(eventId: string): Promise<PickemGroup[]>;
  /** El grupo con su fase; null si no existe. */
  getGroup(groupId: string): Promise<{ group: PickemGroup; stage: PickemStage } | null>;
  /** Sustituye los grupos de la fase (y, en cascada, sus pronósticos). */
  replaceGroups(stageId: string, groups: readonly NewPickemGroup[]): Promise<void>;
  setGroupStandings(groupId: string, standings: readonly string[]): Promise<void>;
  listAiGroupPicks(eventId: string): Promise<AiGroupPick[]>;
  /** Sustituye los pronósticos de la IA de los grupos de esa fase. */
  replaceAiGroupPicks(
    stageId: string,
    picks: readonly Omit<AiGroupPick, "points">[],
  ): Promise<void>;
}
