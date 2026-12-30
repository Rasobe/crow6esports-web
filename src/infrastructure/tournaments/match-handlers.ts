import { ROUTES } from "@config/routes";
import { callAdmin } from "@/application/tournaments/admin-calls";
import {
  addReportReplays,
  areReplaysProof,
  confirmWaitingReplays,
} from "@/application/tournaments/game-replays";
import { markMatchReady } from "@/application/tournaments/match-desk";
import { confirmReport, reportError, submitReport } from "@/application/tournaments/match-reports";
import { setMatchReplay } from "@/application/tournaments/match-replays";
import { settleDueMatches } from "@/application/tournaments/settle-due-matches";
import { getTournamentMatchPage } from "@/application/tournaments/tournaments";
import { isTeamId } from "@/domain/teams/team";
import type { AdminCallRepository, StaffNotifier } from "@/domain/tournaments/admin-call";
import type { BroadcastRepository } from "@/domain/tournaments/broadcast";
import { EVIDENCE_MAX_BYTES, type EvidenceFiles } from "@/domain/tournaments/match-evidence";
import type { MatchReplayRepository } from "@/domain/tournaments/match-replay";
import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import type { ReplayGame } from "@/domain/tournaments/replay-header";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import { isSameOriginStrict, jsonError, redirectTo } from "@/infrastructure/admin/admin-request";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import { adminCallSchema, matchTargetSchema, parseGames } from "./match-schemas";
import { readReplayFile } from "./replay-file";
import { callMessage, conflictMessage, disputeMessage } from "./staff-messages";

interface Deps {
  getTournamentDirectory: () => TournamentDirectory;
  /** Con la clave de servicio: aquí se comprueba antes quién es y qué equipo lleva. */
  getRepository: () => TournamentAdminRepository;
  getEvidenceFiles: () => EvidenceFiles;
  getCalls: () => AdminCallRepository;
  getReplays: () => MatchReplayRepository;
  getGames: () => ReceivedGameRepository;
  getBroadcasts: () => Pick<BroadcastRepository, "listLiveGames">;
  /** Null si no hay canal del staff configurado. */
  getStaffNotifier: () => StaffNotifier | null;
  /** Avisa en Discord a los jugadores de lo que haya cambiado. */
  notifyPlayers: (tournament: Tournament) => Promise<unknown>;
  /** Deja un trabajo en marcha después de responder. */
  runInBackground: (work: Promise<unknown>) => void;
  now: () => Date;
}

/** Una serie tiene como mucho siete partidas. */
const REPLAYS_MAX = 7;
/** La captura, las cabeceras de las repeticiones (unos 15 KB cada una) y los campos. */
const MAX_BODY = EVIDENCE_MAX_BYTES + 256 * 1024;

interface MatchForm {
  fields: Record<string, string>;
  evidence: Blob | null;
  /** La cabecera de cada repetición de la serie. */
  replays: Blob[];
}

async function readMatchForm(request: Request): Promise<MatchForm> {
  const empty: MatchForm = { fields: {}, evidence: null, replays: [] };
  if (Number(request.headers.get("content-length")) > MAX_BODY) return empty;
  try {
    const form = await request.formData();
    const fields: Record<string, string> = {};
    for (const [name, value] of form) {
      if (typeof value === "string") fields[name] = value;
    }
    const file = form.get("evidence");
    // Sin elegir captura, el navegador manda un fichero vacío
    const isFile = (value: FormDataEntryValue | null): value is File =>
      value instanceof Blob && value.size > 0;
    return {
      fields,
      evidence: isFile(file) ? file : null,
      replays: form.getAll("replay").filter(isFile).slice(0, REPLAYS_MAX),
    };
  } catch {
    return empty;
  }
}

type Outcome = { ok: true; done: string } | { ok: false; error: string };

/** Lo que hacen los equipos desde la página del partido. */
export function createMatchActionHandler(deps: Deps) {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const { fields, evidence, replays: files } = await readMatchForm(request);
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
      const replayDeps = {
        games: deps.getGames(),
        listLiveGames: (id: string) => deps.getBroadcasts().listLiveGames(id),
      };
      // Quien llega tarde no se salva por tener abierta la página de antes
      if (await settleDueMatches(repository, page, now)) {
        const before = page;
        page = (await getTournamentMatchPage(directory, slug, number)) ?? page;
        await confirmWaitingReplays(replayDeps, before, page).catch((error: unknown) =>
          console.error("The replays of a settled match could not be saved", error),
        );
      }
      const current = page;
      const { tournament, match } = current;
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

      /** Las repeticiones son un extra: si fallan, el resultado ya está puesto. */
      const followUp = async (outcome: string, replays: readonly ReplayGame[]) => {
        if (outcome !== "settled" && replays.length === 0) return;
        try {
          const after = await getTournamentMatchPage(directory, slug, number);
          if (!after) return;
          if (replays.length > 0) await addReportReplays(replayDeps, after, entryId, replays);
          if (outcome === "settled") await confirmWaitingReplays(replayDeps, current, after);
        } catch (error) {
          console.error("The replays of a result could not be saved", error);
        }
      };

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
            // Antes de leer los ficheros: solo quien puede poner el resultado
            const blocked = reportError(seat, now);
            if (blocked) return { ok: false, error: blocked };
            const bytes = evidence && new Uint8Array(await evidence.arrayBuffer());
            const read = await Promise.all(files.map(readReplayFile));
            const replays = read.filter((replay) => replay !== null);
            // Sin poder comprobarlas, el resultado espera al rival como si no las hubiera
            const isProven = await areReplaysProof(
              replayDeps.games,
              current,
              games,
              replays,
              now,
            ).catch((error: unknown) => {
              console.error("The replays of a result could not be checked", error);
              return false;
            });
            const report = { games, evidence: bytes, isProven };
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
            await followUp(result.outcome, replays);

            if (result.outcome === "settled" && isProven)
              return { ok: true, done: "report_proven" };
            const isUnproven = result.outcome === "waiting" && replays.length > 0;
            return { ok: true, done: `report_${result.outcome}${isUnproven ? "_unproven" : ""}` };
          }
          case "confirm_report": {
            const result = await confirmReport(repository, seat, fields.reportedAt ?? "", now);
            if (!result.ok) return result;
            await followUp(result.outcome, []);
            return { ok: true, done: `report_${result.outcome}` };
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
