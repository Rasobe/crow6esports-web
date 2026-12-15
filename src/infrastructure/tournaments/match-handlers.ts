import { ROUTES } from "@config/routes";
import { callAdmin } from "@/application/tournaments/admin-calls";
import { markMatchReady } from "@/application/tournaments/match-desk";
import { confirmReport, submitReport } from "@/application/tournaments/match-reports";
import { setMatchReplay } from "@/application/tournaments/match-replays";
import { settleDueMatches } from "@/application/tournaments/settle-due-matches";
import { getTournamentMatchPage } from "@/application/tournaments/tournaments";
import { isTeamId } from "@/domain/teams/team";
import type { AdminCallRepository, StaffNotifier } from "@/domain/tournaments/admin-call";
import { EVIDENCE_MAX_BYTES, type EvidenceFiles } from "@/domain/tournaments/match-evidence";
import type { MatchReplayRepository } from "@/domain/tournaments/match-replay";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import { isSameOriginStrict, jsonError, redirectTo } from "@/infrastructure/admin/admin-request";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import { adminCallSchema, matchTargetSchema, parseGames } from "./match-schemas";
import { callMessage, conflictMessage, disputeMessage } from "./staff-messages";

interface Deps {
  getTournamentDirectory: () => TournamentDirectory;
  /** Con la clave de servicio: aquí se comprueba antes quién es y qué equipo lleva. */
  getRepository: () => TournamentAdminRepository;
  getEvidenceFiles: () => EvidenceFiles;
  getCalls: () => AdminCallRepository;
  getReplays: () => MatchReplayRepository;
  /** Null si no hay canal del staff configurado. */
  getStaffNotifier: () => StaffNotifier | null;
  /** Avisa en Discord a los jugadores de lo que haya cambiado. */
  notifyPlayers: (tournament: Tournament) => Promise<unknown>;
  /** Deja un trabajo en marcha después de responder. */
  runInBackground: (work: Promise<unknown>) => void;
  now: () => Date;
}

/** La captura más los campos del formulario. */
const MAX_BODY = EVIDENCE_MAX_BYTES + 64 * 1024;

interface MatchForm {
  fields: Record<string, string>;
  evidence: Blob | null;
}

async function readMatchForm(request: Request): Promise<MatchForm> {
  const empty: MatchForm = { fields: {}, evidence: null };
  if (Number(request.headers.get("content-length")) > MAX_BODY) return empty;
  try {
    const form = await request.formData();
    const fields: Record<string, string> = {};
    for (const [name, value] of form) {
      if (typeof value === "string") fields[name] = value;
    }
    const file = form.get("evidence");
    // Sin elegir captura, el navegador manda un fichero vacío
    return { fields, evidence: file instanceof Blob && file.size > 0 ? file : null };
  } catch {
    return empty;
  }
}

type Outcome = { ok: true; done: string } | { ok: false; error: string };

/** Lo que hacen los equipos desde la página del partido. */
export function createMatchActionHandler(deps: Deps) {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const { fields, evidence } = await readMatchForm(request);
    const listPath = `/${fields.locale === "en" ? "en" : "es"}${ROUTES.tournaments}`;
    const target = matchTargetSchema.safeParse(fields);
    if (!target.success) return redirectTo(listPath);

    const { slug, number } = target.data;
    const path = `${listPath}/${slug}/m/${number}`;
    const fail = (error: string) => redirectTo(`${path}?error=${error}`);
    try {
      const player = await context?.auth.getPlayer();
      if (!context || !player) return fail("login_required");
      const directory = deps.getTournamentDirectory();
      let page = await getTournamentMatchPage(directory, slug, number);
      if (!page) return redirectTo(listPath);

      const entryId = fields.entryId ?? "";
      if (!isTeamId(entryId)) return fail("failed");
      // Los permisos salen de su sesión, nunca del formulario
      const entries = await context.tournamentsFor().myEntries(slug);
      const repository = deps.getRepository();
      const now = deps.now();
      // Quien llega tarde no se salva por tener abierta la página de antes
      if (await settleDueMatches(repository, page, now)) {
        page = (await getTournamentMatchPage(directory, slug, number)) ?? page;
      }
      const { tournament, match } = page;
      const seat = { tournament, match, entries, entryId };

      // El aviso sobra si ya está en el panel: que falle Discord no puede frenar al equipo
      const notifyStaff = (message: string) => {
        const sent = deps.getStaffNotifier()?.publish(message);
        if (!sent) return;
        deps.runInBackground(
          sent.catch((error: unknown) => console.error("Staff could not be notified", error)),
        );
      };
      const { origin } = new URL(request.url);
      const current = { ...page, tournament, match };

      const act = async (): Promise<Outcome> => {
        switch (fields.intent) {
          case "ready": {
            const result = await markMatchReady(
              repository,
              { tournament, match },
              entries,
              entryId,
              now,
            );
            return result.ok ? { ok: true, done: "ready" } : result;
          }
          case "report": {
            const games = parseGames(fields);
            if (!games) return { ok: false, error: "invalid_games" };
            const bytes = evidence && new Uint8Array(await evidence.arrayBuffer());
            const report = { games, evidence: bytes };
            const result = await submitReport(
              repository,
              deps.getEvidenceFiles(),
              seat,
              report,
              now,
            );
            if (!result.ok) return result;
            // El fin del plazo no avisa solo (no hay tareas programadas): se cuenta ya con la hora
            if (result.news?.kind === "conflict") {
              notifyStaff(conflictMessage(current, result.news.until, origin));
            } else if (result.news) {
              notifyStaff(disputeMessage(current, origin));
            }
            return { ok: true, done: `report_${result.outcome}` };
          }
          case "confirm_report": {
            const result = await confirmReport(repository, seat, fields.reportedAt ?? "", now);
            return result.ok ? { ok: true, done: `report_${result.outcome}` } : result;
          }
          case "call_admin": {
            const call = adminCallSchema.safeParse(fields);
            if (!call.success) return { ok: false, error: "failed" };
            const result = await callAdmin(deps.getCalls(), seat, call.data);
            if (!result.ok) return result;
            notifyStaff(callMessage(current, { entryId, ...call.data }, origin));
            return { ok: true, done: "admin_called" };
          }
          case "replay": {
            const result = await setMatchReplay(
              deps.getReplays(),
              match,
              entries,
              entryId,
              fields.replayUrl ?? "",
            );
            if (!result.ok) return result;
            return { ok: true, done: result.removed ? "replay_removed" : "replay_saved" };
          }
          default:
            return { ok: false, error: "failed" };
        }
      };
      const outcome = await act();
      if (outcome.ok) {
        deps.runInBackground(
          deps
            .notifyPlayers(tournament)
            .catch((error: unknown) => console.error("Players could not be notified", error)),
        );
      }
      return outcome.ok ? redirectTo(`${path}?done=${outcome.done}`) : fail(outcome.error);
    } catch (error) {
      console.error("Tournament match action failed", error);
      return fail("failed");
    }
  };
}
