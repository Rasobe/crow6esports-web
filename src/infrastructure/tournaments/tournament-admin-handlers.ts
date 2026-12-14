import { predictBracket } from "@/application/tournaments/predict-bracket";
import { changeRoster } from "@/application/tournaments/change-roster";
import { disqualifyEntry, readmitEntry } from "@/application/tournaments/disqualify";
import { acceptReport } from "@/application/tournaments/match-reports";
import {
  changeTournamentStatus,
  createPlayoffs,
  createTournament,
  deleteTournament,
  dropNoShows,
  generateNextRound,
  recordMatchResult,
  renewMatchRoom,
  reviewEntry,
  saveSeeding,
  setEntryCheckIn,
  setMatchTime,
  startTournament,
  undoStart,
  updateTournamentSettings,
} from "@/application/tournaments/tournament-admin";
import type { AdminCallRepository } from "@/domain/tournaments/admin-call";
import type { BracketPredictor } from "@/domain/tournaments/bracket-prediction";
import type { RosterChangeRepository } from "@/domain/tournaments/roster-change";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
  redirectTo,
} from "@/infrastructure/admin/admin-request";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";
import {
  callIdSchema,
  createTournamentSchema,
  entryIdSchema,
  matchIdSchema,
  matchResultSchema,
  matchTimeSchema,
  parseSeedPositions,
  reportTargetSchema,
  rosterChangeSchema,
  statusChangeSchema,
  tournamentSettingsSchema,
} from "./tournament-admin-schemas";

export interface TournamentAdminDeps {
  getRepository: () => TournamentAdminRepository;
  getCalls: () => AdminCallRepository;
  getRosters: () => RosterChangeRepository;
  createId: () => string;
  /** 10 caracteres [a-z0-9] que no se pueden adivinar: protege el enlace de un torneo privado. */
  createCode: () => string;
  /** Letras y números fáciles de teclear, para las salas. */
  createRoomCode: (length: number) => string;
  now: () => Date;
  /** Null si la IA no está configurada. */
  getPredictor: () => BracketPredictor | null;
  /** Deja un trabajo en marcha después de responder. */
  runInBackground: (work: Promise<unknown>) => void;
}

export const TOURNAMENTS_ADMIN_PAGE = "/admin/tournaments";
const tournamentPage = (slug: string) => `${TOURNAMENTS_ADMIN_PAGE}/${slug}`;

type Fields = Record<string, string>;
type Outcome = { ok: true } | { ok: false; error: string };

const INVALID: Outcome = { ok: false, error: "invalid" };

const back = (base: string, outcome: Outcome, anchor = "") =>
  redirectTo(`${base}?${outcome.ok ? "saved=1" : `error=${outcome.error}`}${anchor}`);

async function readPanelForm(request: Request): Promise<Fields | Response> {
  if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
  return (await readFormFields(request)) ?? redirectTo(`${TOURNAMENTS_ADMIN_PAGE}?error=invalid`);
}

export function createTournamentHandler({
  getRepository,
  createCode,
}: Pick<TournamentAdminDeps, "getRepository" | "createCode">) {
  return async (request: Request): Promise<Response> => {
    const fields = await readPanelForm(request);
    if (fields instanceof Response) return fields;
    const parsed = createTournamentSchema.safeParse(fields);
    if (!parsed.success) return back(TOURNAMENTS_ADMIN_PAGE, INVALID);
    try {
      const result = await createTournament(getRepository(), parsed.data, createCode);
      return result.ok
        ? back(tournamentPage(result.value.slug), result)
        : back(TOURNAMENTS_ADMIN_PAGE, result);
    } catch (error) {
      console.error("Tournament could not be created", error);
      return back(TOURNAMENTS_ADMIN_PAGE, { ok: false, error: "failed" });
    }
  };
}

async function runEntryAction(
  fields: Fields,
  tournament: Tournament,
  { getRepository, now }: TournamentAdminDeps,
): Promise<Outcome> {
  const parsed = entryIdSchema.safeParse(fields);
  if (!parsed.success) return INVALID;
  const repository = getRepository();
  const { entryId } = parsed.data;
  switch (fields.intent) {
    case "accept_entry":
      return reviewEntry(repository, tournament, entryId, true);
    case "reject_entry":
      return reviewEntry(repository, tournament, entryId, false);
    case "check_in":
      return setEntryCheckIn(repository, tournament, entryId, true, now());
    case "disqualify":
      return disqualifyEntry(repository, tournament, entryId, now());
    case "readmit":
      return readmitEntry(repository, tournament, entryId);
    default:
      return setEntryCheckIn(repository, tournament, entryId, false, now());
  }
}

/** La IA puede tardar minutos y no debe frenar el torneo: si falla, se pide otra vez a mano. */
function predictInBackground(tournament: Tournament, deps: TournamentAdminDeps): void {
  const predictor = deps.getPredictor();
  if (!predictor) return;
  deps.runInBackground(
    predictBracket(deps.getRepository(), predictor, tournament).catch((error: unknown) =>
      console.error("The AI bracket prediction could not start", error),
    ),
  );
}

async function runAction(
  fields: Fields,
  tournament: Tournament,
  deps: TournamentAdminDeps,
): Promise<Outcome> {
  const repository = deps.getRepository();
  switch (fields.intent) {
    case "settings": {
      const parsed = tournamentSettingsSchema.safeParse(fields);
      return parsed.success
        ? updateTournamentSettings(repository, tournament, parsed.data)
        : INVALID;
    }
    case "status": {
      const parsed = statusChangeSchema.safeParse(fields);
      return parsed.success
        ? changeTournamentStatus(repository, tournament, parsed.data.status)
        : INVALID;
    }
    case "accept_entry":
    case "reject_entry":
    case "check_in":
    case "undo_check_in":
    case "disqualify":
    case "readmit":
      return runEntryAction(fields, tournament, deps);
    case "change_roster": {
      const parsed = rosterChangeSchema.safeParse(fields);
      return parsed.success
        ? changeRoster(repository, deps.getRosters(), tournament, parsed.data)
        : INVALID;
    }
    case "drop_no_shows":
      return dropNoShows(repository, tournament);
    case "save_seeds":
      return saveSeeding(repository, tournament, parseSeedPositions(fields));
    case "propose_seeds":
      return saveSeeding(repository, tournament, null);
    case "start": {
      const result = await startTournament(repository, tournament, deps.createId, deps.now());
      // El suizo no tiene cuadro hasta los playoffs
      if (result.ok && tournament.format !== "swiss") predictInBackground(tournament, deps);
      return result;
    }
    case "undo_start":
      return undoStart(repository, tournament);
    case "next_round":
      return generateNextRound(repository, tournament, deps.createId, deps.now());
    case "create_playoffs": {
      const result = await createPlayoffs(repository, tournament, deps.createId, deps.now());
      if (result.ok) predictInBackground(tournament, deps);
      return result;
    }
    case "predict": {
      const predictor = deps.getPredictor();
      return predictor
        ? predictBracket(repository, predictor, tournament)
        : { ok: false, error: "ai_not_configured" };
    }
    default:
      return INVALID;
  }
}

/** Vuelve a la parte de la página donde se pulsó. */
const ANCHORS: Record<string, string> = {
  accept_entry: "#inscripciones",
  reject_entry: "#inscripciones",
  check_in: "#inscripciones",
  undo_check_in: "#inscripciones",
  change_roster: "#inscripciones",
  disqualify: "#inscripciones",
  readmit: "#inscripciones",
  drop_no_shows: "#inscripciones",
  save_seeds: "#inscripciones",
  propose_seeds: "#inscripciones",
  next_round: "#partidos",
  create_playoffs: "#partidos",
};

export function createTournamentActionHandler(deps: TournamentAdminDeps) {
  return async (request: Request, rawSlug: string | undefined): Promise<Response> => {
    const fields = await readPanelForm(request);
    if (fields instanceof Response) return fields;
    const slug = slugSchema.safeParse(rawSlug);
    if (!slug.success) return jsonError("not_found", 404);

    const page = tournamentPage(slug.data);
    try {
      const repository = deps.getRepository();
      const tournament = await repository.findBySlug(slug.data);
      if (!tournament) return redirectTo(TOURNAMENTS_ADMIN_PAGE);
      if (fields.intent === "delete") {
        const result = await deleteTournament(repository, tournament, fields.confirmation ?? "");
        return result.ok
          ? redirectTo(`${TOURNAMENTS_ADMIN_PAGE}?deleted=1`)
          : back(page, result, "#borrar");
      }
      if (fields.intent === "result") {
        const parsed = matchResultSchema.safeParse(fields);
        if (!parsed.success) return back(page, { ok: false, error: "invalid_score" }, "#partidos");
        const { matchId, ...score } = parsed.data;
        const result = await recordMatchResult(repository, tournament, matchId, score, deps.now());
        return back(page, result, `#partido-${matchId}`);
      }
      if (fields.intent === "match_time") {
        const parsed = matchTimeSchema.safeParse(fields);
        if (!parsed.success) return back(page, INVALID, "#partidos");
        const { matchId, startsAt } = parsed.data;
        const result = await setMatchTime(repository, tournament, matchId, startsAt);
        return back(page, result, `#partido-${matchId}`);
      }
      if (fields.intent === "accept_report") {
        const parsed = reportTargetSchema.safeParse(fields);
        if (!parsed.success) return back(page, INVALID, "#partidos");
        const result = await acceptReport(repository, tournament, parsed.data, deps.now());
        return back(page, result, `#partido-${parsed.data.matchId}`);
      }
      if (fields.intent === "take_call" || fields.intent === "resolve_call") {
        const parsed = callIdSchema.safeParse(fields);
        if (!parsed.success) return back(page, INVALID, "#partidos");
        const calls = deps.getCalls();
        const { callId } = parsed.data;
        await (fields.intent === "take_call"
          ? calls.take(tournament.id, callId)
          : calls.resolve(tournament.id, callId));
        return back(page, { ok: true }, "#partidos");
      }
      if (fields.intent === "new_room") {
        const parsed = matchIdSchema.safeParse(fields);
        if (!parsed.success) return back(page, INVALID, "#partidos");
        const { matchId } = parsed.data;
        const result = await renewMatchRoom(repository, tournament, matchId, deps.createRoomCode);
        return back(page, result, `#partido-${matchId}`);
      }
      const outcome = await runAction(fields, tournament, deps);
      return back(page, outcome, ANCHORS[fields.intent ?? ""]);
    } catch (error) {
      console.error("Tournament action failed", error);
      return back(page, { ok: false, error: "failed" });
    }
  };
}
