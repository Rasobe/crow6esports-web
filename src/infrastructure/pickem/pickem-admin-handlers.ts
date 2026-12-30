import {
  addPickemTeam,
  recordSeriesResult,
  setPickemSeriesTeams,
  changePickemLoserDrop,
  createPickemEvent,
  deletePickemEvent,
  generatePickemBracket,
  importPickemTeams,
  removePickemTeam,
  saveSeriesBatch,
  setPickemEventSeason,
  setPickemEventStatus,
  swapPickemSeriesSides,
} from "@/application/pickem/pickem-admin";
import {
  announceGroupStage,
  announceMatchday,
  postDaySummary,
  postFinalSummary,
} from "@/application/pickem/announce";
import { importTeamSheet } from "@/application/pickem/import-team-sheet";
import {
  createPlayoffsFromSwiss,
  generateSwissRound,
  setSwissRules,
} from "@/application/pickem/pickem-swiss-admin";
import {
  assignPickemGroups,
  assignPickemGroupsBySeed,
  checkStatusChange,
  clearLeagueTable,
  createPickemEventWithStages,
  createPlayoffsFromGroups,
  ensureBracketStage,
  getStagesDetail,
  isTeamInGroup,
  recordGroupStandings,
  scheduleGroupStage,
} from "@/application/pickem/pickem-stages-admin";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import {
  generateAiPredictions,
  refreshAiPredictions,
} from "@/application/pickem/generate-ai-predictions";
import type { PickemAnnouncer } from "@/domain/pickem/announcements";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { generateAiGroupPredictions } from "@/application/pickem/generate-ai-group-predictions";
import type { AiPredictor } from "@/domain/pickem/ai-predictor";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type { TournamentSource } from "@/domain/pickem/tournament-source";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
  redirectTo,
} from "@/infrastructure/admin/admin-request";
import {
  createEventSchema,
  groupCountSchema,
  groupScheduleSchema,
  parseGroupAssignment,
  parseSeedMap,
  parsePlaces,
  parseStandings,
  eventSeasonSchema,
  eventStatusSchema,
  importUrlSchema,
  parseDropChange,
  parseTeamsFix,
  parseSeriesBatch,
  resultSchema,
  seriesIdSchema,
  slugSchema,
  swissRulesSchema,
  teamIdSchema,
  teamSchema,
} from "./pickem-admin-schemas";
import { readTeamCsv } from "./team-csv";

export interface PickemAdminDeps {
  getRepository: () => PickemRepository;
  /** Fases y grupos. Sin él, el panel funciona como antes de que existieran las fases. */
  getStageRepository?: () => PickemStageRepository;
  createId: () => string;
  /** Null si falta la clave de la API de Claude. */
  getPredictor?: () => AiPredictor | null;
  /** Null si falta el webhook de Discord. */
  getAnnouncer?: () => PickemAnnouncer | null;
  getLeaderboard?: () => LeaderboardReader;
  /** De dónde se importan los equipos (Liquipedia). */
  getTournamentSource?: () => TournamentSource;
  /** Dirección pública de la página de predicciones que se enlaza en los avisos. */
  playUrl?: string;
  /** Dirección pública del ranking, que enlaza el cierre del torneo. */
  rankingUrl?: string;
}

export const PICKEM_ADMIN_PAGE = "/admin/pickem";
const CREATE_PAGE = `${PICKEM_ADMIN_PAGE}/new`;
const eventPage = (slug: string) => `${PICKEM_ADMIN_PAGE}/${slug}`;

type Outcome = { ok: true } | { ok: false; error: string };
type Fields = Record<string, string>;

const done = (base: string, outcome: Outcome, anchor = "") =>
  redirectTo(`${base}?${outcome.ok ? "saved=1" : `error=${outcome.error}`}${anchor}`);

const INVALID: Outcome = { ok: false, error: "invalid" };

/** Origen y cuerpo: lo común a todas las escrituras del panel. La sesión ya la comprobó el middleware. */
async function readPanelForm(request: Request): Promise<Fields | Response> {
  if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
  return (await readFormFields(request)) ?? redirectTo(`${PICKEM_ADMIN_PAGE}?error=invalid`);
}

export function createPickemEventHandler({ getRepository, getStageRepository }: PickemAdminDeps) {
  return async (request: Request): Promise<Response> => {
    const fields = await readPanelForm(request);
    if (fields instanceof Response) return fields;

    const parsed = createEventSchema.safeParse(fields);
    if (!parsed.success) return done(CREATE_PAGE, INVALID);
    // Es la dirección de la página de crear: ese evento no se podría abrir
    if (parsed.data.slug === "new") return done(CREATE_PAGE, { ok: false, error: "slug_taken" });

    try {
      const { structure, ...input } = parsed.data;
      const event = getStageRepository
        ? await createPickemEventWithStages(getRepository(), getStageRepository(), input, structure)
        : await createPickemEvent(getRepository(), input);
      return event
        ? done(eventPage(event.slug), { ok: true })
        : done(CREATE_PAGE, { ok: false, error: "slug_taken" });
    } catch (error) {
      console.error("Pickem event could not be created", error);
      return done(CREATE_PAGE, { ok: false, error: "failed" });
    }
  };
}

async function runEventAction(
  intent: string | undefined,
  fields: Fields,
  event: PickemEvent,
  {
    getRepository,
    getStageRepository,
    createId,
    getPredictor,
    getAnnouncer,
    getLeaderboard,
    getTournamentSource,
    playUrl = "",
    rankingUrl = playUrl,
  }: PickemAdminDeps,
): Promise<Outcome> {
  const repository = getRepository();
  const stages = getStageRepository?.();
  switch (intent) {
    case "status": {
      const parsed = eventStatusSchema.safeParse(fields);
      if (!parsed.success) return INVALID;
      if (stages) {
        const ready = await checkStatusChange(stages, event, parsed.data.status);
        if (!ready.ok) return ready;
      }
      await setPickemEventStatus(repository, event.id, parsed.data.status);
      return { ok: true };
    }
    case "season": {
      const parsed = eventSeasonSchema.safeParse(fields);
      if (!parsed.success) return INVALID;
      await setPickemEventSeason(repository, event.id, parsed.data.season);
      return { ok: true };
    }
    case "add_team": {
      const parsed = teamSchema.safeParse(fields);
      if (!parsed.success) return INVALID;
      return addPickemTeam(repository, { ...parsed.data, eventId: event.id });
    }
    case "import_teams": {
      const parsed = importUrlSchema.safeParse(fields);
      if (!parsed.success || !getTournamentSource) return INVALID;
      return importPickemTeams(repository, getTournamentSource(), event.id, parsed.data.url);
    }
    case "import_sheet": {
      if (!stages) return INVALID;
      const read = readTeamCsv(fields.csv ?? "");
      if (!read.ok) return { ok: false, error: read.error };
      return importTeamSheet(repository, stages, event, read.rows);
    }
    case "delete_team": {
      const parsed = teamIdSchema.safeParse(fields);
      if (!parsed.success) return INVALID;
      if (
        stages &&
        (await isTeamInGroup(stages, event.id, parsed.data.teamId)) &&
        !(await clearLeagueTable(stages, event))
      ) {
        return { ok: false, error: "team_in_group" };
      }
      return removePickemTeam(repository, event.id, parsed.data.teamId);
    }
    case "generate_bracket": {
      if (stages) {
        // Con grupos o suizo, el cuadro sale de su clasificación: "Crear playoffs"
        const detail = await getStagesDetail(stages, event.id);
        if (detail.groupStage) return { ok: false, error: "use_group_playoffs" };
        if (detail.swissStage) return { ok: false, error: "use_swiss_playoffs" };
        await ensureBracketStage(stages, event);
      }
      return generatePickemBracket(repository, event, createId);
    }
    case "assign_groups": {
      const groups = parseGroupAssignment(fields);
      if (!stages || !groups) return INVALID;
      return assignPickemGroups(repository, stages, event, groups);
    }
    case "assign_groups_snake": {
      const parsed = groupCountSchema.safeParse(fields);
      if (!stages || !parsed.success) return INVALID;
      return assignPickemGroupsBySeed(repository, stages, event, parsed.data.groupCount);
    }
    case "schedule_groups": {
      const parsed = groupScheduleSchema.safeParse(fields);
      if (!stages || !parsed.success) return INVALID;
      return scheduleGroupStage(stages, event, parsed.data);
    }
    case "group_standings": {
      const parsed = parseStandings(fields);
      if (!stages || !parsed) return INVALID;
      return recordGroupStandings(stages, event, parsed.groupId, parsed.standings);
    }
    case "build_playoffs": {
      const seedMap = parseSeedMap(fields.seedMap);
      if (!stages) return INVALID;
      if (!seedMap) return { ok: false, error: "invalid_seed_map" };
      return createPlayoffsFromGroups(repository, stages, event, seedMap, createId);
    }
    case "swiss_rules": {
      const parsed = swissRulesSchema.safeParse(fields);
      if (!stages || !parsed.success) return INVALID;
      return setSwissRules(repository, stages, event, parsed.data);
    }
    case "swiss_round": {
      if (!stages) return INVALID;
      return generateSwissRound(repository, stages, event, createId);
    }
    case "swiss_playoffs": {
      const order = parsePlaces(fields);
      if (!stages || !order) return INVALID;
      return createPlayoffsFromSwiss(repository, stages, event, order, createId);
    }
    case "generate_ai": {
      const predictor = getPredictor?.();
      if (!predictor) return { ok: false, error: "ai_not_configured" };
      return generateAiPredictions(repository, predictor, event);
    }
    case "generate_ai_groups": {
      const predictor = getPredictor?.();
      if (!predictor) return { ok: false, error: "ai_not_configured" };
      if (!stages) return INVALID;
      const result = await generateAiGroupPredictions(repository, stages, predictor, event);
      // Mensajes propios de los grupos: los genéricos hablan del cuadro
      if (!result.ok && (result.error === "ai_locked" || result.error === "ai_invalid")) {
        return { ok: false, error: `${result.error}_groups` };
      }
      return result;
    }
    case "refresh_ai": {
      const predictor = getPredictor?.();
      if (!predictor) return { ok: false, error: "ai_not_configured" };
      return refreshAiPredictions(repository, predictor, event);
    }
    case "announce_groups":
    case "announce_day":
    case "post_summary":
    case "post_final": {
      const announcer = getAnnouncer?.();
      if (!announcer || !getLeaderboard) return { ok: false, error: "discord_not_configured" };
      if (intent === "announce_groups") {
        return stages ? announceGroupStage(stages, announcer, event, playUrl) : INVALID;
      }
      if (intent === "announce_day") return announceMatchday(repository, announcer, event, playUrl);
      return intent === "post_summary"
        ? postDaySummary(repository, getLeaderboard(), announcer, event, playUrl)
        : postFinalSummary(repository, getLeaderboard(), announcer, event, rankingUrl, stages);
    }
    default:
      return INVALID;
  }
}

/**
 * El cuadro es un solo formulario: "Guardar todo" guarda cada serie que cambió y el "Guardar" de
 * una fila (`only`) solo esa. Vuelve a la serie que falló o a la de la fila.
 */
async function saveBoard(
  fields: Fields,
  event: PickemEvent,
  { getRepository }: PickemAdminDeps,
): Promise<Response> {
  const back = eventPage(event.slug);
  const edits = parseSeriesBatch(fields);
  const rowAnchor = fields.only ? `#serie-${fields.only}` : "";
  if (!edits) return done(back, INVALID, rowAnchor);

  const result = await saveSeriesBatch(getRepository(), event.id, edits);
  if (!result.ok) return done(back, result, `#serie-${result.seriesId}`);
  return redirectTo(`${back}?saved=${result.saved}${rowAnchor || "#pickem-series-title"}`);
}

/** Los botones de orden del cuadro: "Invertir" (`swap`) y "Cambiar" de un desplegable (`move`). */
async function reorderBoard(
  fields: Fields,
  event: PickemEvent,
  { getRepository }: PickemAdminDeps,
): Promise<Response> {
  const back = eventPage(event.slug);
  if (fields.fixTeams) {
    const fix = parseTeamsFix(fields);
    if (!fix) return done(back, INVALID);
    const result = await setPickemSeriesTeams(getRepository(), event.id, fix.seriesId, fix);
    return done(back, result, `#serie-${fix.seriesId}`);
  }
  if (fields.swap) {
    const id = seriesIdSchema.safeParse(fields.swap);
    if (!id.success) return done(back, INVALID);
    const result = await swapPickemSeriesSides(getRepository(), event.id, id.data);
    return done(back, result, `#serie-${id.data}`);
  }
  const drop = parseDropChange(fields);
  if (!drop) return done(back, INVALID);
  const result = await changePickemLoserDrop(getRepository(), event.id, drop.target, drop.sourceId);
  return done(back, result, `#serie-${drop.target.seriesId}`);
}

/** La vista rápida del móvil: solo el resultado de una serie, como "3-1", y vuelve a sí misma. */
async function saveQuickResult(
  fields: Fields,
  event: PickemEvent,
  { getRepository }: PickemAdminDeps,
): Promise<Response> {
  const back = `${eventPage(event.slug)}/live`;
  const id = seriesIdSchema.safeParse(fields.seriesId);
  const [scoreA = "", scoreB = ""] = (fields.score ?? "").split("-");
  const result = resultSchema.safeParse({ scoreA, scoreB });
  if (!id.success || !result.success || !result.data) return done(back, INVALID);
  const anchor = `#serie-${id.data}`;
  const repository = getRepository();
  const series = await repository.getSeries(id.data);
  if (series?.eventId !== event.id) return done(back, INVALID, anchor);
  return done(back, await recordSeriesResult(repository, id.data, result.data), anchor);
}

export function createPickemEventActionHandler(deps: PickemAdminDeps) {
  return async (request: Request, rawSlug: string | undefined): Promise<Response> => {
    const fields = await readPanelForm(request);
    if (fields instanceof Response) return fields;

    const slug = slugSchema.safeParse(rawSlug);
    if (!slug.success) return jsonError("not_found", 404);

    try {
      const event = await deps.getRepository().getEventBySlug(slug.data);
      if (!event) return redirectTo(PICKEM_ADMIN_PAGE);
      if (fields.intent === "quick_result") return await saveQuickResult(fields, event, deps);
      if (fields.intent === "delete_event") {
        const deleted = await deletePickemEvent(deps.getRepository(), event);
        return deleted.ok
          ? redirectTo(`${PICKEM_ADMIN_PAGE}?deleted=1`)
          : done(eventPage(event.slug), deleted);
      }
      if (fields.intent === "save_series") {
        const reorder = fields.swap || fields.move || fields.fixTeams;
        return await (reorder ? reorderBoard : saveBoard)(fields, event, deps);
      }
      return done(eventPage(event.slug), await runEventAction(fields.intent, fields, event, deps));
    } catch (error) {
      console.error("Pickem event action failed", error);
      return done(eventPage(slug.data), { ok: false, error: "failed" });
    }
  };
}
