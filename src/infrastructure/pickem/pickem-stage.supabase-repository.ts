import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventFormat } from "@/domain/pickem/pickem-event";
import type {
  AiGroupPick,
  GroupZone,
  PickemGroup,
  PickemStage,
  SeedMap,
  StageKind,
  SwissRules,
} from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";

const STAGES = "pickem_stages";
const GROUPS = "pickem_groups";
const AI_GROUP_PICKS = "pickem_ai_group_predictions";

interface StageRow {
  id: string;
  event_id: string;
  position: number;
  kind: StageKind;
  name: string;
  starts_at: string | null;
  bracket_format: EventFormat | null;
  zones: GroupZone[] | null;
  seed_map: SeedMap | null;
  swiss_wins: number | null;
  swiss_losses: number | null;
}

interface GroupRow {
  id: string;
  stage_id: string;
  name: string;
  position: number;
  team_ids: string[];
  standings: string[] | null;
}

const STAGE_COLUMNS =
  "id, event_id, position, kind, name, starts_at, bracket_format, zones, seed_map, swiss_wins, swiss_losses";
const GROUP_COLUMNS = "id, stage_id, name, position, team_ids, standings";

const toSwissRules = (row: StageRow): SwissRules | null =>
  row.swiss_wins !== null && row.swiss_losses !== null
    ? { wins: row.swiss_wins, losses: row.swiss_losses }
    : null;

export const toStage = (row: StageRow): PickemStage => ({
  id: row.id,
  eventId: row.event_id,
  position: row.position,
  kind: row.kind,
  name: row.name,
  startsAt: row.starts_at,
  bracketFormat: row.bracket_format,
  zones: row.zones ?? [],
  seedMap: row.seed_map,
  swiss: toSwissRules(row),
});

export const toGroup = (row: GroupRow): PickemGroup => ({
  id: row.id,
  stageId: row.stage_id,
  name: row.name,
  position: row.position,
  teamIds: row.team_ids,
  standings: row.standings,
});

interface AiGroupPickRow {
  group_id: string;
  team_order: string[];
  reason_es: string;
  reason_en: string;
  points: number | null;
}

export const toAiGroupPick = (row: AiGroupPickRow): AiGroupPick => ({
  groupId: row.group_id,
  order: row.team_order,
  reason: { es: row.reason_es, en: row.reason_en },
  points: row.points,
});

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

export function createSupabasePickemStageRepository(client: SupabaseClient): PickemStageRepository {
  return {
    async listStages(eventId) {
      const { data, error } = await client
        .from(STAGES)
        .select(STAGE_COLUMNS)
        .eq("event_id", eventId)
        .order("position");
      fail("list the pickem stages", error);
      return ((data ?? []) as StageRow[]).map(toStage);
    },

    async createStages(stages) {
      if (stages.length === 0) return;
      const { error } = await client.from(STAGES).insert(
        stages.map((stage) => ({
          event_id: stage.eventId,
          position: stage.position,
          kind: stage.kind,
          name: stage.name,
          starts_at: stage.startsAt,
          bracket_format: stage.bracketFormat,
          zones: stage.zones,
          seed_map: stage.seedMap,
          swiss_wins: stage.swiss?.wins ?? null,
          swiss_losses: stage.swiss?.losses ?? null,
        })),
      );
      fail("create the pickem stages", error);
    },

    async updateSwissRules(stageId, { wins, losses }) {
      const { error } = await client
        .from(STAGES)
        .update({ swiss_wins: wins, swiss_losses: losses })
        .eq("id", stageId);
      fail("update the swiss rules", error);
    },

    async updateGroupStage(stageId, { startsAt, zones }) {
      const { error } = await client
        .from(STAGES)
        .update({ starts_at: startsAt, zones })
        .eq("id", stageId);
      fail("update the group stage", error);
    },

    async saveSeedMap(stageId, seedMap) {
      const { error } = await client.from(STAGES).update({ seed_map: seedMap }).eq("id", stageId);
      fail("save the seed map", error);
    },

    async listGroups(eventId) {
      const { data, error } = await client
        .from(GROUPS)
        .select(`${GROUP_COLUMNS}, ${STAGES}!inner(event_id, position)`)
        .eq(`${STAGES}.event_id`, eventId)
        .order("position");
      fail("list the pickem groups", error);
      return ((data ?? []) as unknown as (GroupRow & { pickem_stages: { position: number } })[])
        .sort(
          (a, b) => a.pickem_stages.position - b.pickem_stages.position || a.position - b.position,
        )
        .map(toGroup);
    },

    async getGroup(groupId) {
      const { data, error } = await client
        .from(GROUPS)
        .select(`${GROUP_COLUMNS}, ${STAGES}!inner(${STAGE_COLUMNS})`)
        .eq("id", groupId)
        .maybeSingle();
      fail("read the pickem group", error);
      if (!data) return null;
      const row = data as unknown as GroupRow & { pickem_stages: StageRow };
      return { group: toGroup(row), stage: toStage(row.pickem_stages) };
    },

    async replaceGroups(stageId, groups) {
      const removed = await client.from(GROUPS).delete().eq("stage_id", stageId);
      fail("clear the pickem groups", removed.error);
      if (groups.length === 0) return;
      const { error } = await client.from(GROUPS).insert(
        groups.map((group) => ({
          stage_id: group.stageId,
          name: group.name,
          position: group.position,
          team_ids: group.teamIds,
        })),
      );
      fail("save the pickem groups", error);
    },

    async setGroupStandings(groupId, standings) {
      const { error } = await client
        .from(GROUPS)
        .update({ standings: [...standings] })
        .eq("id", groupId);
      fail("save the group standings", error);
    },

    async listAiGroupPicks(eventId) {
      const { data, error } = await client
        .from(AI_GROUP_PICKS)
        .select(
          `group_id, team_order, reason_es, reason_en, points, ${GROUPS}!inner(${STAGES}!inner(event_id))`,
        )
        .eq(`${GROUPS}.${STAGES}.event_id`, eventId);
      fail("list the AI group picks", error);
      return ((data ?? []) as unknown as AiGroupPickRow[]).map(toAiGroupPick);
    },

    async replaceAiGroupPicks(stageId, picks) {
      const { data, error } = await client.from(GROUPS).select("id").eq("stage_id", stageId);
      fail("list the groups of the stage", error);
      const groupIds = ((data ?? []) as { id: string }[]).map((row) => row.id);
      if (groupIds.length > 0) {
        const removed = await client.from(AI_GROUP_PICKS).delete().in("group_id", groupIds);
        fail("clear the AI group picks", removed.error);
      }
      if (picks.length === 0) return;
      const inserted = await client.from(AI_GROUP_PICKS).insert(
        picks.map((pick) => ({
          group_id: pick.groupId,
          team_order: pick.order,
          reason_es: pick.reason.es,
          reason_en: pick.reason.en,
        })),
      );
      fail("save the AI group picks", inserted.error);
    },
  };
}
