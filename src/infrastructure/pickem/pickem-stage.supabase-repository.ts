import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventFormat } from "@/domain/pickem/pickem-event";
import type {
  GroupZone,
  PickemGroup,
  PickemStage,
  SeedMap,
  StageKind,
} from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";

const STAGES = "pickem_stages";
const GROUPS = "pickem_groups";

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
  "id, event_id, position, kind, name, starts_at, bracket_format, zones, seed_map";
const GROUP_COLUMNS = "id, stage_id, name, position, team_ids, standings";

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
});

export const toGroup = (row: GroupRow): PickemGroup => ({
  id: row.id,
  stageId: row.stage_id,
  name: row.name,
  position: row.position,
  teamIds: row.team_ids,
  standings: row.standings,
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
        })),
      );
      fail("create the pickem stages", error);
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
  };
}
