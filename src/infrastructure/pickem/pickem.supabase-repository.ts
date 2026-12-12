import type { SupabaseClient } from "@supabase/supabase-js";
import type { AiPrediction } from "@/domain/pickem/ai-prediction";
import type {
  EventFormat,
  EventStatus,
  PickemEvent,
  PickemTeam,
} from "@/domain/pickem/pickem-event";
import type {
  BestOf,
  SeriesSide,
  PickemSeries,
  SeriesSlot,
  SeriesStatus,
  SlotRef,
} from "@/domain/pickem/pickem-series";
import type {
  NewPickemTeam,
  PickemRepository,
  PointsUpdate,
  StoredPick,
} from "@/domain/pickem/pickem.repository";

const EVENTS = "pickem_events";
const TEAMS = "pickem_teams";
const SERIES = "pickem_series";
const PREDICTIONS = "pickem_predictions";
const AI_PREDICTIONS = "pickem_ai_predictions";
const UNIQUE_VIOLATION = "23505";

export interface EventRow {
  id: string;
  slug: string;
  name: string;
  starts_on: string;
  ends_on: string;
  format: EventFormat;
  status: EventStatus;
  season: number;
}

export interface TeamRow {
  id: string;
  event_id: string;
  name: string;
  logo_url: string | null;
  region: string;
  seed: number;
  players: string[];
  tag: string | null;
  player_mmr: (number | null)[] | null;
}

export interface SeriesRow {
  id: string;
  event_id: string;
  side: SeriesSide;
  round: number;
  position: number;
  best_of: BestOf;
  team_a_id: string | null;
  team_b_id: string | null;
  starts_at: string | null;
  score_a: number | null;
  score_b: number | null;
  winner_id: string | null;
  status: SeriesStatus;
  next_winner_series_id: string | null;
  next_winner_slot: SeriesSlot | null;
  next_loser_series_id: string | null;
  next_loser_slot: SeriesSlot | null;
}

interface PickRow {
  id: string;
  series_id: string;
  winner_id: string;
  score_a: number;
  score_b: number;
}

const EVENT_COLUMNS = "id, slug, name, starts_on, ends_on, format, status, season";
const TEAM_COLUMNS = "id, event_id, name, logo_url, region, seed, players, tag, player_mmr";
const SERIES_COLUMNS =
  "id, event_id, side, round, position, best_of, team_a_id, team_b_id, starts_at, score_a, " +
  "score_b, winner_id, status, next_winner_series_id, next_winner_slot, next_loser_series_id, " +
  "next_loser_slot";
const PICK_COLUMNS = "id, series_id, winner_id, score_a, score_b";

export const toEvent = (row: EventRow): PickemEvent => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  startsOn: row.starts_on,
  endsOn: row.ends_on,
  format: row.format,
  status: row.status,
  season: row.season,
});

export const toTeam = (row: TeamRow): PickemTeam => ({
  id: row.id,
  eventId: row.event_id,
  name: row.name,
  logoUrl: row.logo_url,
  region: row.region,
  seed: row.seed,
  players: row.players,
  tag: row.tag,
  playerMmr: row.player_mmr,
});

const toTeamRow = (team: NewPickemTeam) => ({
  event_id: team.eventId,
  name: team.name,
  logo_url: team.logoUrl,
  region: team.region,
  seed: team.seed,
  players: team.players,
  tag: team.tag ?? null,
  player_mmr: team.playerMmr ?? null,
});

const toRef = (seriesId: string | null, slot: SeriesSlot | null): SlotRef | null =>
  seriesId && slot ? { seriesId, slot } : null;

export const toSeries = (row: SeriesRow): PickemSeries => ({
  id: row.id,
  eventId: row.event_id,
  side: row.side,
  round: row.round,
  position: row.position,
  bestOf: row.best_of,
  teamAId: row.team_a_id,
  teamBId: row.team_b_id,
  startsAt: row.starts_at,
  scoreA: row.score_a,
  scoreB: row.score_b,
  winnerId: row.winner_id,
  status: row.status,
  winnerTo: toRef(row.next_winner_series_id, row.next_winner_slot),
  loserTo: toRef(row.next_loser_series_id, row.next_loser_slot),
});

export const toSeriesRow = (series: PickemSeries): SeriesRow => ({
  id: series.id,
  event_id: series.eventId,
  side: series.side,
  round: series.round,
  position: series.position,
  best_of: series.bestOf,
  team_a_id: series.teamAId,
  team_b_id: series.teamBId,
  starts_at: series.startsAt,
  score_a: series.scoreA,
  score_b: series.scoreB,
  winner_id: series.winnerId,
  status: series.status,
  next_winner_series_id: series.winnerTo?.seriesId ?? null,
  next_winner_slot: series.winnerTo?.slot ?? null,
  next_loser_series_id: series.loserTo?.seriesId ?? null,
  next_loser_slot: series.loserTo?.slot ?? null,
});

interface AiPredictionRow extends Omit<PickRow, "id"> {
  confidence: number;
  reason_es: string;
  reason_en: string;
}

const AI_PREDICTION_COLUMNS =
  "series_id, winner_id, score_a, score_b, confidence, reason_es, reason_en, pickem_series!inner(event_id)";

export const toAiPrediction = (row: AiPredictionRow): AiPrediction => ({
  seriesId: row.series_id,
  winnerId: row.winner_id,
  scoreA: row.score_a,
  scoreB: row.score_b,
  confidence: row.confidence,
  reason: { es: row.reason_es, en: row.reason_en },
});

const toPick = (row: PickRow): StoredPick => ({
  id: row.id,
  seriesId: row.series_id,
  winnerId: row.winner_id,
  scoreA: row.score_a,
  scoreB: row.score_b,
});

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Una consulta por valor de puntos (hay muy pocos distintos), no una por predicción. */
async function savePoints(
  client: SupabaseClient,
  table: string,
  updates: readonly PointsUpdate[],
): Promise<void> {
  const byPoints = new Map<number, string[]>();
  for (const { id, points } of updates) byPoints.set(points, [...(byPoints.get(points) ?? []), id]);

  await Promise.all(
    [...byPoints].map(async ([points, ids]) => {
      const { error } = await client.from(table).update({ points }).in("id", ids);
      fail("save the points", error);
    }),
  );
}

export function createSupabasePickemRepository(client: SupabaseClient): PickemRepository {
  return {
    async listEvents() {
      const { data, error } = await client
        .from(EVENTS)
        .select(EVENT_COLUMNS)
        .order("starts_on", { ascending: false });
      fail("list the pickem events", error);
      return (data as EventRow[]).map(toEvent);
    },

    async getEventBySlug(slug) {
      const { data, error } = await client
        .from(EVENTS)
        .select(EVENT_COLUMNS)
        .eq("slug", slug)
        .maybeSingle();
      fail("read the pickem event", error);
      return data ? toEvent(data as EventRow) : null;
    },

    async createEvent(event) {
      const { data, error } = await client
        .from(EVENTS)
        .insert({
          slug: event.slug,
          name: event.name,
          starts_on: event.startsOn,
          ends_on: event.endsOn,
          format: event.format,
          season: event.season,
        })
        .select(EVENT_COLUMNS)
        .single();
      if (error?.code === UNIQUE_VIOLATION) return null;
      fail("create the pickem event", error);
      return toEvent(data as EventRow);
    },

    async updateEventSeason(eventId, season) {
      const { error } = await client.from(EVENTS).update({ season }).eq("id", eventId);
      fail("update the pickem event season", error);
    },

    async updateEventStatus(eventId, status) {
      const { error } = await client.from(EVENTS).update({ status }).eq("id", eventId);
      fail("update the pickem event", error);
    },

    async deleteEvent(eventId) {
      const { error } = await client.from(EVENTS).delete().eq("id", eventId);
      fail("delete the pickem event", error);
    },

    async listTeams(eventId) {
      const { data, error } = await client
        .from(TEAMS)
        .select(TEAM_COLUMNS)
        .eq("event_id", eventId)
        .order("seed");
      fail("list the pickem teams", error);
      return (data as TeamRow[]).map(toTeam);
    },

    async addTeam(team) {
      const { error } = await client.from(TEAMS).insert(toTeamRow(team));
      fail("add the pickem team", error);
    },

    async replaceTeams(eventId, teams) {
      const removed = await client.from(TEAMS).delete().eq("event_id", eventId);
      fail("clear the pickem teams", removed.error);
      if (teams.length === 0) return;
      // Un solo insert: si una fila falla, no entra ninguna
      const { error } = await client.from(TEAMS).insert(teams.map(toTeamRow));
      fail("replace the pickem teams", error);
    },

    async listTeamLogos() {
      const { data, error } = await client
        .from(TEAMS)
        .select(`name, logo_url, ${EVENTS}!inner(starts_on)`)
        .not("logo_url", "is", null);
      fail("list the pickem team logos", error);
      return (
        data as unknown as {
          name: string;
          logo_url: string;
          pickem_events: { starts_on: string };
        }[]
      ).map((row) => ({
        name: row.name,
        logoUrl: row.logo_url,
        eventStartsOn: row.pickem_events.starts_on,
      }));
    },

    async deleteTeam(eventId, teamId) {
      const { error } = await client.from(TEAMS).delete().eq("event_id", eventId).eq("id", teamId);
      fail("delete the pickem team", error);
    },

    async updateTeamLogo(teamId, logoUrl) {
      const { error } = await client.from(TEAMS).update({ logo_url: logoUrl }).eq("id", teamId);
      fail("update the team logo", error);
    },

    async listSeries(eventId) {
      const { data, error } = await client
        .from(SERIES)
        .select(SERIES_COLUMNS)
        .eq("event_id", eventId)
        .order("side")
        .order("round")
        .order("position");
      fail("list the pickem series", error);
      return (data as unknown as SeriesRow[]).map(toSeries);
    },

    async getSeries(seriesId) {
      const { data, error } = await client
        .from(SERIES)
        .select(SERIES_COLUMNS)
        .eq("id", seriesId)
        .maybeSingle();
      fail("read the pickem series", error);
      return data ? toSeries(data as unknown as SeriesRow) : null;
    },

    async replaceSeries(eventId, series) {
      const removed = await client
        .from(SERIES)
        .delete()
        .eq("event_id", eventId)
        .neq("side", "swiss");
      fail("clear the pickem bracket", removed.error);
      if (series.length === 0) return;
      // El cuadro siempre es la última fase de tipo cuadro del evento
      const stage = await client
        .from("pickem_stages")
        .select("id")
        .eq("event_id", eventId)
        .eq("kind", "bracket")
        .order("position", { ascending: false })
        .limit(1)
        .maybeSingle();
      fail("find the bracket stage", stage.error);
      const stageId = (stage.data as { id: string } | null)?.id ?? null;
      const { error } = await client
        .from(SERIES)
        .insert(series.map((item) => ({ ...toSeriesRow(item), stage_id: stageId })));
      fail("save the pickem bracket", error);
    },

    async addStageSeries(stageId, series) {
      if (series.length === 0) return;
      const { error } = await client
        .from(SERIES)
        .insert(series.map((item) => ({ ...toSeriesRow(item), stage_id: stageId })));
      fail("add the series of the stage", error);
    },

    async saveSeries(series) {
      if (series.length === 0) return;
      const { error } = await client.from(SERIES).upsert(series.map(toSeriesRow));
      fail("save the pickem series", error);
    },

    async updateSchedule(seriesId, { startsAt, bestOf }) {
      const { error } = await client
        .from(SERIES)
        .update({ starts_at: startsAt, best_of: bestOf })
        .eq("id", seriesId);
      fail("schedule the pickem series", error);
    },

    async swapSeriesSides(seriesId) {
      const { error } = await client.rpc("pickem_swap_series_sides", { p_series_id: seriesId });
      fail("swap the sides of the series", error);
    },

    async listUserPicks(seriesId) {
      const { data, error } = await client
        .from(PREDICTIONS)
        .select(PICK_COLUMNS)
        .eq("series_id", seriesId);
      fail("list the predictions", error);
      return (data as PickRow[]).map(toPick);
    },

    async deleteUserPicksOutside(seriesId, teamIds) {
      let query = client.from(PREDICTIONS).delete().eq("series_id", seriesId);
      if (teamIds.length > 0) query = query.not("winner_id", "in", `(${teamIds.join(",")})`);
      const { data, error } = await query.select("id");
      fail("delete the predictions that no longer fit", error);
      return (data ?? []).length;
    },

    async listEventUserPicks(eventId) {
      const { data, error } = await client
        .from(PREDICTIONS)
        .select("series_id, winner_id, score_a, score_b, pickem_series!inner(event_id)")
        .eq("pickem_series.event_id", eventId);
      fail("list the predictions of the event", error);
      return (data as unknown as Omit<PickRow, "id">[]).map((row) => ({
        seriesId: row.series_id,
        winnerId: row.winner_id,
        scoreA: row.score_a,
        scoreB: row.score_b,
      }));
    },

    async listEventScoredPicks(eventId) {
      const picks = await client
        .from(PREDICTIONS)
        .select("user_id, series_id, points, pickem_series!inner(event_id)")
        .eq("pickem_series.event_id", eventId);
      fail("list the scored predictions", picks.error);
      const rows = picks.data as unknown as {
        user_id: string;
        series_id: string;
        points: number | null;
      }[];
      const userIds = [...new Set(rows.map((row) => row.user_id))];
      if (userIds.length === 0) return [];
      const profiles = await client
        .from("profiles")
        .select("user_id, display_name")
        .in("user_id", userIds);
      fail("list the player names", profiles.error);
      const names = new Map(
        (profiles.data as { user_id: string; display_name: string }[]).map((row) => [
          row.user_id,
          row.display_name,
        ]),
      );
      return rows.flatMap((row) => {
        const displayName = names.get(row.user_id);
        return displayName ? [{ displayName, seriesId: row.series_id, points: row.points }] : [];
      });
    },

    async listAiPoints(eventId) {
      const { data, error } = await client
        .from(AI_PREDICTIONS)
        .select("series_id, points, pickem_series!inner(event_id)")
        .eq("pickem_series.event_id", eventId);
      fail("list the AI points", error);
      return (data as unknown as { series_id: string; points: number | null }[]).map((row) => ({
        seriesId: row.series_id,
        points: row.points,
      }));
    },

    async listAiPicks(seriesId) {
      const { data, error } = await client
        .from(AI_PREDICTIONS)
        .select(PICK_COLUMNS)
        .eq("series_id", seriesId);
      fail("list the AI predictions", error);
      return (data as PickRow[]).map(toPick);
    },

    async listAiPredictions(eventId) {
      const { data, error } = await client
        .from(AI_PREDICTIONS)
        .select(AI_PREDICTION_COLUMNS)
        .eq("pickem_series.event_id", eventId);
      fail("list the AI predictions of the event", error);
      return (data as unknown as AiPredictionRow[]).map(toAiPrediction);
    },

    async replaceAiPredictions(eventId, predictions) {
      const { data, error } = await client.from(SERIES).select("id").eq("event_id", eventId);
      fail("list the series of the event", error);
      const seriesIds = (data as { id: string }[]).map((row) => row.id);
      if (seriesIds.length > 0) {
        const removed = await client.from(AI_PREDICTIONS).delete().in("series_id", seriesIds);
        fail("clear the AI predictions", removed.error);
      }
      if (predictions.length === 0) return;
      const inserted = await client.from(AI_PREDICTIONS).insert(
        predictions.map((prediction) => ({
          series_id: prediction.seriesId,
          winner_id: prediction.winnerId,
          score_a: prediction.scoreA,
          score_b: prediction.scoreB,
          confidence: prediction.confidence,
          reason_es: prediction.reason.es,
          reason_en: prediction.reason.en,
        })),
      );
      fail("save the AI predictions", inserted.error);
    },

    async upsertAiPredictions(predictions) {
      if (predictions.length === 0) return;
      const { error } = await client.from(AI_PREDICTIONS).upsert(
        predictions.map((prediction) => ({
          series_id: prediction.seriesId,
          winner_id: prediction.winnerId,
          score_a: prediction.scoreA,
          score_b: prediction.scoreB,
          confidence: prediction.confidence,
          reason_es: prediction.reason.es,
          reason_en: prediction.reason.en,
          generated_at: new Date().toISOString(),
        })),
        { onConflict: "series_id" },
      );
      fail("update the AI predictions", error);
    },

    saveUserPoints: (updates) => savePoints(client, PREDICTIONS, updates),
    saveAiPoints: (updates) => savePoints(client, AI_PREDICTIONS, updates),
  };
}
