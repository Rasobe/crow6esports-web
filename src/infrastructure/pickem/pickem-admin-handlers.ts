import {
  addPickemTeam,
  createPickemEvent,
  generatePickemBracket,
  recordSeriesResult,
  removePickemTeam,
  schedulePickemSeries,
  setPickemEventStatus,
} from "@/application/pickem/pickem-admin";
import { announceMatchday, postDaySummary } from "@/application/pickem/announce";
import { generateAiPredictions } from "@/application/pickem/generate-ai-predictions";
import type { PickemAnnouncer } from "@/domain/pickem/announcements";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import type { AiPredictor } from "@/domain/pickem/ai-predictor";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
  redirectTo,
} from "@/infrastructure/admin/admin-request";
import {
  createEventSchema,
  eventStatusSchema,
  resultSchema,
  scheduleSchema,
  seriesFormSchema,
  seriesIdSchema,
  slugSchema,
  teamIdSchema,
  teamSchema,
} from "./pickem-admin-schemas";

export interface PickemAdminDeps {
  getRepository: () => PickemRepository;
  createId: () => string;
  /** Null si falta la clave de la API de Claude. */
  getPredictor?: () => AiPredictor | null;
  /** Null si falta el webhook de Discord. */
  getAnnouncer?: () => PickemAnnouncer | null;
  getLeaderboard?: () => LeaderboardReader;
  /** Dirección pública de la página de predicciones que se enlaza en los avisos. */
  playUrl?: string;
}

export const PICKEM_ADMIN_PAGE = "/admin/pickem";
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

export function createPickemEventHandler({ getRepository }: PickemAdminDeps) {
  return async (request: Request): Promise<Response> => {
    const fields = await readPanelForm(request);
    if (fields instanceof Response) return fields;

    const parsed = createEventSchema.safeParse(fields);
    if (!parsed.success) return done(PICKEM_ADMIN_PAGE, INVALID);

    try {
      const event = await createPickemEvent(getRepository(), parsed.data);
      return event
        ? done(eventPage(event.slug), { ok: true })
        : done(PICKEM_ADMIN_PAGE, { ok: false, error: "slug_taken" });
    } catch (error) {
      console.error("Pickem event could not be created", error);
      return done(PICKEM_ADMIN_PAGE, { ok: false, error: "failed" });
    }
  };
}

async function runEventAction(
  intent: string | undefined,
  fields: Fields,
  event: PickemEvent,
  {
    getRepository,
    createId,
    getPredictor,
    getAnnouncer,
    getLeaderboard,
    playUrl = "",
  }: PickemAdminDeps,
): Promise<Outcome> {
  const repository = getRepository();
  switch (intent) {
    case "status": {
      const parsed = eventStatusSchema.safeParse(fields);
      if (!parsed.success) return INVALID;
      await setPickemEventStatus(repository, event.id, parsed.data.status);
      return { ok: true };
    }
    case "add_team": {
      const parsed = teamSchema.safeParse(fields);
      if (!parsed.success) return INVALID;
      return addPickemTeam(repository, { ...parsed.data, eventId: event.id });
    }
    case "delete_team": {
      const parsed = teamIdSchema.safeParse(fields);
      if (!parsed.success) return INVALID;
      return removePickemTeam(repository, event.id, parsed.data.teamId);
    }
    case "generate_bracket":
      return generatePickemBracket(repository, event, createId);
    case "generate_ai": {
      const predictor = getPredictor?.();
      if (!predictor) return { ok: false, error: "ai_not_configured" };
      return generateAiPredictions(repository, predictor, event);
    }
    case "announce_day":
    case "post_summary": {
      const announcer = getAnnouncer?.();
      if (!announcer || !getLeaderboard) return { ok: false, error: "discord_not_configured" };
      return intent === "announce_day"
        ? announceMatchday(repository, announcer, event, playUrl)
        : postDaySummary(repository, getLeaderboard(), announcer, event, playUrl);
    }
    default:
      return INVALID;
  }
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
      return done(eventPage(event.slug), await runEventAction(fields.intent, fields, event, deps));
    } catch (error) {
      console.error("Pickem event action failed", error);
      return done(eventPage(slug.data), { ok: false, error: "failed" });
    }
  };
}

export function createPickemSeriesHandler({ getRepository }: PickemAdminDeps) {
  return async (request: Request, rawId: string | undefined): Promise<Response> => {
    const fields = await readPanelForm(request);
    if (fields instanceof Response) return fields;

    const id = seriesIdSchema.safeParse(rawId);
    const form = seriesFormSchema.safeParse(fields);
    if (!id.success || !form.success) return jsonError("not_found", 404);

    // La vista rápida del móvil manda solo el resultado, como "3-1", y vuelve a sí misma
    const quick = fields.mode === "result";
    const back = quick ? `${eventPage(form.data.event)}/live` : eventPage(form.data.event);
    const anchor = `#serie-${id.data}`;
    if (quick) {
      const [scoreA = "", scoreB = ""] = (fields.score ?? "").split("-");
      const result = resultSchema.safeParse({ scoreA, scoreB });
      if (!result.success || !result.data) return done(back, INVALID, anchor);
      try {
        return done(back, await recordSeriesResult(getRepository(), id.data, result.data), anchor);
      } catch (error) {
        console.error("Pickem quick result could not be saved", error);
        return done(back, { ok: false, error: "failed" }, anchor);
      }
    }

    const schedule = scheduleSchema.safeParse(fields);
    const result = resultSchema.safeParse(fields);
    if (!schedule.success || !result.success) return done(back, INVALID, anchor);

    // Un solo "Guardar" por serie: la hora y el formato siempre, el resultado si hay marcador
    try {
      const repository = getRepository();
      const scheduled = await schedulePickemSeries(repository, id.data, schedule.data);
      if (!scheduled.ok || !result.data) return done(back, scheduled, anchor);
      return done(back, await recordSeriesResult(repository, id.data, result.data), anchor);
    } catch (error) {
      console.error("Pickem series could not be saved", error);
      return done(back, { ok: false, error: "failed" }, anchor);
    }
  };
}
