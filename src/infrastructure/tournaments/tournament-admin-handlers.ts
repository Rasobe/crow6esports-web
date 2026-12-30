import { z } from "zod";
import { predictBracket } from "@/application/tournaments/predict-bracket";
import { changeRoster } from "@/application/tournaments/change-roster";
import { disqualifyEntry, readmitEntry } from "@/application/tournaments/disqualify";
import {
  dismissReports,
  hideMessage,
  muteAuthor,
  showMessage,
  unmutePlayer,
  type ModerationResult,
} from "@/application/tournaments/chat-moderation";
import { acceptReport } from "@/application/tournaments/match-reports";
import { callTakenNotification } from "@/application/tournaments/tournament-notifications";
import {
  publishAnnouncement,
  removeAnnouncement,
  type AnnouncementResult,
} from "@/application/tournaments/announcements";
import {
  addTestEntries,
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
import type { ChatModeration } from "@/domain/tournaments/chat-moderation";
import { ANNOUNCEMENT_MAX, type AnnouncementRepository } from "@/domain/tournaments/announcement";
import type { EvidenceFiles } from "@/domain/tournaments/match-evidence";
import { numberMatches } from "@/domain/tournaments/match-number";
import type { NotificationOutbox } from "@/domain/players/notification";
import type { DecisionLog } from "@/domain/tournaments/decision";
import type { RosterChangeRepository } from "@/domain/tournaments/roster-change";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import { defaultRegistrationClose, type Tournament } from "@/domain/tournaments/tournament";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
  redirectTo,
} from "@/infrastructure/admin/admin-request";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";
import { describeDecision, type TournamentSnapshot } from "./decision-text";
import { NOTIFICATION_LINKS } from "./notify-players";
import {
  callIdSchema,
  chatMessageIdSchema,
  chatUserIdSchema,
  createTournamentSchema,
  entryIdSchema,
  matchIdSchema,
  matchResultSchema,
  matchTimeSchema,
  parseSeedPositions,
  reasonSchema,
  reportTargetSchema,
  rosterChangeSchema,
  statusChangeSchema,
  testEntriesSchema,
  tournamentSettingsSchema,
  withRuleSections,
} from "./tournament-admin-schemas";

export interface TournamentAdminDeps {
  getRepository: () => TournamentAdminRepository;
  getEvidenceFiles: () => Pick<EvidenceFiles, "removeForMatch">;
  getCalls: () => AdminCallRepository;
  getDecisions: () => DecisionLog;
  getChatModeration: () => ChatModeration;
  /** Los avisos de la campana de los jugadores. */
  getOutbox: () => NotificationOutbox;
  getAnnouncements: () => AnnouncementRepository;
  getRosters: () => RosterChangeRepository;
  createId: () => string;
  /** 10 caracteres [a-z0-9] que no se pueden adivinar: protege el enlace de un torneo privado. */
  createCode: () => string;
  /** Letras y números fáciles de teclear, para las salas. */
  createRoomCode: (length: number) => string;
  now: () => Date;
  /** Null si la IA no está configurada. */
  getPredictor: () => BracketPredictor | null;
  /** Las repeticiones que esperaban a que se cerrara su serie pasan a contar. */
  confirmWaitingReplays: (before: TournamentSnapshot, after: TournamentSnapshot) => Promise<void>;
  /** Avisa en Discord a los jugadores de lo que haya cambiado. */
  notifyPlayers: (tournament: Tournament) => Promise<unknown>;
  /** Deja un trabajo en marcha después de responder. */
  runInBackground: (work: Promise<unknown>) => void;
}

export const TOURNAMENTS_ADMIN_PAGE = "/admin/tournaments";
const CREATE_PAGE = `${TOURNAMENTS_ADMIN_PAGE}/new`;
const tournamentPage = (slug: string) => `${TOURNAMENTS_ADMIN_PAGE}/${slug}`;
export const broadcastDeskPage = (slug: string) => `${tournamentPage(slug)}/live`;

type Fields = Record<string, string>;
type Outcome = { ok: true } | { ok: false; error: string };

const INVALID: Outcome = { ok: false, error: "invalid" };

const back = (base: string, outcome: Outcome, anchor = "") =>
  redirectTo(`${base}?${outcome.ok ? "saved=1" : `error=${outcome.error}`}${anchor}`);

async function readPanelForm(request: Request): Promise<Fields | Response> {
  if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
  const fields = await readFormFields(request);
  return fields ? withRuleSections(fields) : redirectTo(`${TOURNAMENTS_ADMIN_PAGE}?error=invalid`);
}

export function createTournamentHandler({
  getRepository,
  createCode,
  now,
}: Pick<TournamentAdminDeps, "getRepository" | "createCode" | "now">) {
  return async (request: Request): Promise<Response> => {
    const fields = await readPanelForm(request);
    if (fields instanceof Response) return fields;
    const parsed = createTournamentSchema.safeParse(fields);
    if (!parsed.success) return back(CREATE_PAGE, INVALID);
    try {
      const { startsAt, registrationClosesAt } = parsed.data;
      const draft = {
        ...parsed.data,
        registrationClosesAt: registrationClosesAt ?? defaultRegistrationClose(startsAt, now()),
      };
      const result = await createTournament(getRepository(), draft, createCode);
      return result.ok
        ? back(tournamentPage(result.value.slug), result)
        : back(CREATE_PAGE, result);
    } catch (error) {
      console.error("Tournament could not be created", error);
      return back(CREATE_PAGE, { ok: false, error: "failed" });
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
    case "add_test_entries": {
      const parsed = testEntriesSchema.safeParse(fields);
      return parsed.success
        ? addTestEntries(repository, tournament, parsed.data.count, deps.now())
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
      return undoStart(repository, deps.getEvidenceFiles(), tournament);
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
  add_test_entries: "#inscripciones",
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
  take_call: "#partidos",
  resolve_call: "#partidos",
  next_round: "#partidos",
  create_playoffs: "#partidos",
  announce: "#anuncios",
  delete_announcement: "#anuncios",
};

/** Desde el chat de un partido se vuelve al partido; desde la lista de reportes, a la lista. */
const MODERATION_INTENTS = new Set([
  "hide_message",
  "show_message",
  "dismiss_reports",
  "mute_author",
  "unmute",
]);

/** Acciones de un partido. Null si no es una de ellas. */
async function runMatchAction(
  fields: Fields,
  tournament: Tournament,
  deps: TournamentAdminDeps,
): Promise<Outcome | null> {
  const repository = deps.getRepository();
  switch (fields.intent) {
    case "result": {
      const parsed = matchResultSchema.safeParse(fields);
      if (!parsed.success) return { ok: false, error: "invalid_score" };
      const { matchId, ...score } = parsed.data;
      return recordMatchResult(repository, tournament, matchId, score, deps.now());
    }
    case "match_time": {
      const parsed = matchTimeSchema.safeParse(fields);
      return parsed.success
        ? setMatchTime(repository, tournament, parsed.data.matchId, parsed.data.startsAt)
        : INVALID;
    }
    case "accept_report": {
      const parsed = reportTargetSchema.safeParse(fields);
      return parsed.success
        ? acceptReport(repository, tournament, parsed.data, deps.now())
        : INVALID;
    }
    case "new_room": {
      const parsed = matchIdSchema.safeParse(fields);
      return parsed.success
        ? renewMatchRoom(repository, tournament, parsed.data.matchId, deps.createRoomCode)
        : INVALID;
    }
    case "take_call":
    case "resolve_call": {
      const parsed = callIdSchema.safeParse(fields);
      if (!parsed.success) return INVALID;
      const calls = deps.getCalls();
      const { callId } = parsed.data;
      await (fields.intent === "take_call"
        ? calls.take(tournament.id, callId)
        : calls.resolve(tournament.id, callId));
      return { ok: true };
    }
    default:
      return null;
  }
}

function anchorOf({ intent = "", matchId }: Fields): string {
  const anchor = ANCHORS[intent];
  if (anchor !== undefined) return anchor;
  if (matchIdSchema.safeParse({ matchId }).success) return `#partido-${matchId}`;
  return MODERATION_INTENTS.has(intent) ? "#moderacion" : "";
}

async function takeSnapshot(
  tournament: Tournament,
  deps: TournamentAdminDeps,
  intent: string | undefined,
): Promise<TournamentSnapshot> {
  const repository = deps.getRepository();
  const isCall = intent === "take_call" || intent === "resolve_call";
  const [entries, matches, calls] = await Promise.all([
    repository.listEntries(tournament),
    repository.listMatches(tournament.id),
    isCall ? deps.getCalls().listOpen(tournament.id) : [],
  ]);
  return { tournament, entries, matches, calls };
}

/** Corregir un partido cerrado y descalificar hay que explicarlo. */
const needsReason = ({ intent, matchId }: Fields, { matches }: TournamentSnapshot): boolean =>
  intent === "disqualify" ||
  (intent === "result" &&
    matches.some((match) => match.id === matchId && match.status === "finished"));

/** Pueden fallar a medias, con parte del cambio ya guardado: se apuntan igualmente. */
const PARTIAL_ACTIONS = new Set(["disqualify", "drop_no_shows"]);

/** False si la decisión no se ha podido apuntar: la acción ya está hecha. */
async function logDecision(
  fields: Fields,
  before: TournamentSnapshot,
  adminEmail: string,
  deps: TournamentAdminDeps,
): Promise<boolean> {
  try {
    const { id, slug } = before.tournament;
    const tournament = await deps.getRepository().findBySlug(slug);
    if (!tournament) return false;
    const after = await takeSnapshot(tournament, deps, undefined);
    const described = describeDecision(fields, before, after);
    if (!described) return true;
    const reason = reasonSchema.safeParse(fields.reason);
    await deps.getDecisions().add(id, {
      ...described,
      adminEmail,
      action: fields.intent ?? "",
      reason: reason.success ? reason.data : null,
    });
    return true;
  } catch (error) {
    console.error("The admin decision could not be logged", error);
    return false;
  }
}

type ModerationRejection = { ok: false; error: string };
const INVALID_MODERATION: ModerationRejection = { ok: false, error: "invalid" };

/** Silenciar es una sanción: hay que explicarla. Null si no es una acción del chat. */
async function runModeration(
  fields: Fields,
  tournament: Tournament,
  adminEmail: string,
  moderation: ChatModeration,
): Promise<ModerationResult | ModerationRejection | null> {
  if (fields.intent === "unmute") {
    const parsed = chatUserIdSchema.safeParse(fields);
    return parsed.success
      ? unmutePlayer(moderation, { tournamentId: tournament.id, userId: parsed.data.userId })
      : INVALID_MODERATION;
  }
  const action = {
    hide_message: hideMessage,
    show_message: showMessage,
    dismiss_reports: dismissReports,
  }[fields.intent ?? ""];
  if (!action && fields.intent !== "mute_author") return null;
  const parsed = chatMessageIdSchema.safeParse(fields);
  if (!parsed.success) return INVALID_MODERATION;
  const target = { tournamentId: tournament.id, messageId: parsed.data.messageId, adminEmail };
  if (action) return action(moderation, target);
  const reason = reasonSchema.safeParse(fields.reason);
  return reason.success
    ? muteAuthor(moderation, target, reason.data)
    : { ok: false, error: "reason_required" };
}

const announceSchema = z.object({ body: z.string().trim().min(1).max(ANNOUNCEMENT_MAX) });
const announcementIdSchema = z.object({ announcementId: z.coerce.number().int().positive() });

/** Null si no es una acción de los anuncios. */
async function runAnnouncement(
  fields: Fields,
  tournament: Tournament,
  adminEmail: string,
  deps: TournamentAdminDeps,
): Promise<AnnouncementResult | null> {
  const announcementDeps = {
    announcements: deps.getAnnouncements(),
    outbox: deps.getOutbox(),
    links: NOTIFICATION_LINKS,
  };
  if (fields.intent === "announce") {
    const parsed = announceSchema.safeParse(fields);
    if (!parsed.success) return { ok: false, error: "invalid" };
    const entries = await deps.getRepository().listEntries(tournament);
    return publishAnnouncement(
      announcementDeps,
      { tournament, entries },
      { body: parsed.data.body, adminEmail },
    );
  }
  if (fields.intent === "delete_announcement") {
    const parsed = announcementIdSchema.safeParse(fields);
    return parsed.success
      ? removeAnnouncement(announcementDeps, tournament, parsed.data.announcementId)
      : { ok: false, error: "invalid" };
  }
  return null;
}

/**
 * Moderar el chat y los anuncios no cambian el torneo: no sirve comparar antes y después, así que
 * cada acción trae su propio resumen para el registro de decisiones.
 */
async function runSelfLogged(
  fields: Fields,
  tournament: Tournament,
  adminEmail: string,
  deps: TournamentAdminDeps,
): Promise<Outcome | null> {
  const result =
    (await runModeration(fields, tournament, adminEmail, deps.getChatModeration())) ??
    (await runAnnouncement(fields, tournament, adminEmail, deps));
  if (!result) return null;
  if (!result.ok) return result;
  if (!result.summary) return { ok: true };
  try {
    const reason = reasonSchema.safeParse(fields.reason);
    await deps.getDecisions().add(tournament.id, {
      matchId: result.matchId,
      summary: result.summary,
      adminEmail,
      action: fields.intent ?? "",
      reason: reason.success ? reason.data : null,
    });
    return { ok: true };
  } catch (error) {
    console.error("The admin decision could not be logged", error);
    return { ok: false, error: "not_logged" };
  }
}

/** El equipo que llamó ve en la campana que un admin la está atendiendo. */
function notifyCallTaken(fields: Fields, before: TournamentSnapshot, deps: TournamentAdminDeps) {
  const call = before.calls.find(({ id }) => id === fields.callId);
  if (fields.intent !== "take_call" || !call || call.takenAt) return;
  const notification = callTakenNotification(
    call,
    { ...before, numbers: numberMatches(before.matches) },
    NOTIFICATION_LINKS,
  );
  if (!notification) return;
  deps.runInBackground(
    deps
      .getOutbox()
      .deliver(before.tournament.id, [notification])
      .catch((error: unknown) => console.error("The call notification failed", error)),
  );
}

/** Las acciones que cierran una serie. */
const CLOSING_INTENTS = new Set(["result", "accept_report"]);

/** El resultado ya está guardado: si esto falla, las repeticiones se quedan para el staff. */
async function countReplays(
  before: TournamentSnapshot,
  tournament: Tournament,
  deps: TournamentAdminDeps,
): Promise<void> {
  try {
    await deps.confirmWaitingReplays(before, await takeSnapshot(tournament, deps, undefined));
  } catch (error) {
    console.error("The replays of a match closed by the staff could not be saved", error);
  }
}

/** `adminEmail` sale de la sesión que ha comprobado el middleware, nunca del formulario. */
export function createTournamentActionHandler(deps: TournamentAdminDeps) {
  return async (
    request: Request,
    rawSlug: string | undefined,
    adminEmail: string | undefined,
  ): Promise<Response> => {
    if (!adminEmail) return jsonError("forbidden", 403);
    const fields = await readPanelForm(request);
    if (fields instanceof Response) return fields;
    const slug = slugSchema.safeParse(rawSlug);
    if (!slug.success) return jsonError("not_found", 404);

    // Cerrar una serie desde la mesa de realización vuelve a la mesa
    const page =
      fields.returnTo === "live" ? broadcastDeskPage(slug.data) : tournamentPage(slug.data);
    try {
      const repository = deps.getRepository();
      const tournament = await repository.findBySlug(slug.data);
      if (!tournament) return redirectTo(TOURNAMENTS_ADMIN_PAGE);
      if (fields.intent === "delete") {
        const result = await deleteTournament(
          repository,
          deps.getEvidenceFiles(),
          tournament,
          fields.confirmation ?? "",
        );
        return result.ok
          ? redirectTo(`${TOURNAMENTS_ADMIN_PAGE}?deleted=1`)
          : back(page, result, "#borrar");
      }

      const anchor = anchorOf(fields);
      const selfLogged = await runSelfLogged(fields, tournament, adminEmail, deps);
      if (selfLogged) return back(page, selfLogged, anchor);
      const before = await takeSnapshot(tournament, deps, fields.intent);
      if (needsReason(fields, before) && !reasonSchema.safeParse(fields.reason).success) {
        return back(page, { ok: false, error: "reason_required" }, anchor);
      }
      const outcome =
        (await runMatchAction(fields, tournament, deps)) ??
        (await runAction(fields, tournament, deps));
      if (!outcome.ok && !PARTIAL_ACTIONS.has(fields.intent ?? "")) {
        return back(page, outcome, anchor);
      }
      if (outcome.ok) notifyCallTaken(fields, before, deps);
      if (outcome.ok && CLOSING_INTENTS.has(fields.intent ?? "")) {
        await countReplays(before, tournament, deps);
      }
      const isLogged = await logDecision(fields, before, adminEmail, deps);
      // Con el estado de ahora: abrir el check-in o generar el cuadro también avisa
      deps.runInBackground(
        repository
          .findBySlug(tournament.slug)
          .then((fresh) => fresh && deps.notifyPlayers(fresh))
          .catch((error: unknown) => console.error("Players could not be notified", error)),
      );
      return back(
        page,
        isLogged || !outcome.ok ? outcome : { ok: false, error: "not_logged" },
        anchor,
      );
    } catch (error) {
      console.error("Tournament action failed", error);
      return back(page, { ok: false, error: "failed" });
    }
  };
}
