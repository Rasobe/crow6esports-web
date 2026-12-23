import { ROUTES } from "@config/routes";
import { z } from "zod";
import {
  addPlayerNote,
  banPlayer,
  deletePlayer,
  deletePlayerNote,
  editPlayerProfile,
  editPlayerRanks,
  liftPlayerBan,
  setPlayerReview,
} from "@/application/players/player-admin";
import type { AdminRole } from "@/domain/admin/admin-access";
import type { PlayerAccountRemover } from "@/domain/pickem/player.repository";
import type { MmrCutoffs } from "@/domain/players/mmr-ranks";
import type { NotificationOutbox } from "@/domain/players/notification";
import type { PlayerAdminRepository } from "@/domain/players/player-admin.repository";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
  redirectTo,
} from "@/infrastructure/admin/admin-request";
import { madridLocalToIso } from "@/infrastructure/pickem/madrid-time";

const LIST_PAGE = "/admin/players";
const ACCOUNT_PATH = "/account";
const TOURNAMENTS_PATH = ROUTES.tournaments;

const target = {
  userId: z.uuid(),
  publicId: z.string().regex(/^[a-z0-9]{6,32}$/),
};
const requestSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("profile"),
    ...target,
    displayName: z.string().max(256),
    trackerUrl: z.string().max(512).default(""),
  }),
  z.object({ intent: z.literal("ranks"), ...target }),
  z.object({
    intent: z.literal("review"),
    ...target,
    status: z.string().max(16),
    reason: z.string().max(2000).default(""),
  }),
  z.object({ intent: z.literal("note"), ...target, body: z.string().max(4000).default("") }),
  z.object({
    intent: z.literal("delete_note"),
    ...target,
    noteId: z.coerce.number().int().positive(),
  }),
  z.object({
    intent: z.literal("ban"),
    ...target,
    reason: z.string().max(2000).default(""),
    /** Último día del veto (AAAA-MM-DD), incluido; vacío, sin fecha de fin. */
    lastDay: z.string().max(10).default(""),
  }),
  z.object({ intent: z.literal("unban"), ...target }),
  z.object({ intent: z.literal("delete"), ...target }),
]);

interface PlayerAdminHandlerDeps {
  getRepository: () => PlayerAdminRepository;
  getOutbox: () => NotificationOutbox;
  getRemover: () => PlayerAccountRemover;
  getCutoffs: () => Promise<MmrCutoffs>;
  now: () => Date;
}

interface StaffSession {
  /** Comprobados por el middleware, nunca sacados del formulario. */
  email: string | undefined;
  role: AdminRole | undefined;
}

/** Los cambios del staff en la ficha de un jugador; vuelve a ella con el resultado. */
export function createPlayerAdminHandler(deps: PlayerAdminHandlerDeps) {
  return async (request: Request, { email, role }: StaffSession): Promise<Response> => {
    if (!isSameOriginStrict(request) || !email) return jsonError("forbidden", 403);
    const fields = (await readFormFields(request)) ?? {};
    const parsed = requestSchema.safeParse(fields);
    if (!parsed.success) return redirectTo(`${LIST_PAGE}?error=invalid`);
    const { intent, userId, publicId } = parsed.data;
    const back = (query: string) => redirectTo(`${LIST_PAGE}/${publicId}?${query}`);
    const repository = deps.getRepository();

    try {
      switch (parsed.data.intent) {
        case "profile": {
          const result = await editPlayerProfile(repository, userId, parsed.data, email);
          return back(result.ok ? "done=profile" : `error=${result.error}`);
        }
        case "ranks": {
          const cutoffs = await deps.getCutoffs();
          const result = await editPlayerRanks(repository, userId, fields, cutoffs, email);
          return back(result.ok ? "done=ranks" : `error=${result.error}`);
        }
        case "review": {
          const result = await setPlayerReview(
            { repository, outbox: deps.getOutbox(), accountPath: ACCOUNT_PATH },
            userId,
            parsed.data,
            email,
            deps.now(),
          );
          return back(result.ok ? `done=review_${parsed.data.status}` : `error=${result.error}`);
        }
        case "note": {
          const result = await addPlayerNote(repository, userId, parsed.data.body, email);
          return back(result.ok ? "done=note" : `error=${result.error}`);
        }
        case "delete_note": {
          const result = await deletePlayerNote(repository, userId, parsed.data.noteId, {
            email,
            role,
          });
          return back(result.ok ? "done=note_deleted" : `error=${result.error}`);
        }
        case "ban": {
          const { reason, lastDay } = parsed.data;
          const endsAt = lastDay ? madridLocalToIso(`${lastDay}T23:59`) : null;
          if (lastDay && !endsAt) return back("error=invalid_ban_end");
          const result = await banPlayer(
            { repository, outbox: deps.getOutbox(), tournamentsPath: TOURNAMENTS_PATH },
            userId,
            { reason, endsAt },
            email,
            deps.now(),
          );
          return back(result.ok ? "done=ban" : `error=${result.error}`);
        }
        case "unban": {
          const result = await liftPlayerBan(repository, userId, email);
          return back(result.ok ? "done=unban" : `error=${result.error}`);
        }
        default: {
          const result = await deletePlayer(deps.getRemover(), role, userId);
          return result.ok
            ? redirectTo(`${LIST_PAGE}?done=deleted`)
            : back(`error=${result.error}`);
        }
      }
    } catch (error) {
      console.error(`Player admin change failed (${intent})`, error);
      return back("error=failed");
    }
  };
}
