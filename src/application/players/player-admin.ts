import type { AdminRole } from "@/domain/admin/admin-access";
import { DEFAULT_PAGE_SIZE } from "@/domain/admin/pagination";
import type { MmrCutoffs } from "@/domain/players/mmr-ranks";
import type { NotificationOutbox } from "@/domain/players/notification";
import {
  isPlayerSort,
  isPlayerStatusFilter,
  parseBanReason,
  parseNote,
  parsePlayerProfile,
  parseRankForm,
  PLAYER_SEARCH_MAX,
  reviewReason,
  type PlayerProfileError,
} from "@/domain/players/player-admin";
import type { PlayerAdminRepository, PlayerSearch } from "@/domain/players/player-admin.repository";
import { isRankReviewStatus } from "@/domain/players/rank-review";
import { isPlaylist, parseMmr } from "@/domain/players/rl-profile";
import type { PlayerAccountRemover } from "@/domain/pickem/player.repository";

/** Lo que llega por la URL del listado, ya saneado. */
export function toPlayerSearch(params: {
  q?: string | null;
  status?: string | null;
  page?: string | null;
  playlist?: string | null;
  min?: string | null;
  max?: string | null;
  sort?: string | null;
}): PlayerSearch {
  const page = Number.parseInt(params.page ?? "", 10);
  return {
    query: (params.q ?? "").trim().slice(0, PLAYER_SEARCH_MAX),
    status: isPlayerStatusFilter(params.status) ? params.status : "all",
    playlist: params.playlist && isPlaylist(params.playlist) ? params.playlist : null,
    minMmr: parseMmr(params.min ?? ""),
    maxMmr: parseMmr(params.max ?? ""),
    sort: isPlayerSort(params.sort) ? params.sort : "newest",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    pageSize: DEFAULT_PAGE_SIZE,
  };
}

export const searchAdminPlayers = (repository: PlayerAdminRepository, search: PlayerSearch) =>
  repository.search(search);

export const getAdminPlayer = (repository: PlayerAdminRepository, publicId: string) =>
  repository.get(publicId);

type Fail<E extends string> = { ok: false; error: E };
type Result<E extends string> = { ok: true } | Fail<E>;

export async function editPlayerProfile(
  repository: PlayerAdminRepository,
  userId: string,
  fields: { displayName: string; trackerUrl: string },
  actor: string,
): Promise<Result<PlayerProfileError | "not_found">> {
  const profile = parsePlayerProfile(fields.displayName, fields.trackerUrl);
  if (typeof profile === "string") return { ok: false, error: profile };
  const outcome = await repository.updateProfile(userId, profile, actor);
  return outcome === "saved" ? { ok: true } : { ok: false, error: outcome };
}

export async function editPlayerRanks(
  repository: PlayerAdminRepository,
  userId: string,
  fields: Readonly<Record<string, string | undefined>>,
  cutoffs: MmrCutoffs,
  actor: string,
): Promise<Result<"invalid_ranks" | "not_found" | "tracker_taken">> {
  const ranks = parseRankForm(fields, cutoffs);
  if (!ranks) return { ok: false, error: "invalid_ranks" };
  const outcome = await repository.updateRanks(userId, ranks, fields.verify === "on", actor);
  return outcome === "saved" ? { ok: true } : { ok: false, error: outcome };
}

interface BanDeps {
  repository: PlayerAdminRepository;
  outbox: NotificationOutbox;
  /** Ruta sin idioma a la que lleva el aviso. */
  tournamentsPath: string;
}

interface ReviewDeps {
  repository: PlayerAdminRepository;
  outbox: NotificationOutbox;
  /** Ruta sin idioma de la cuenta, donde el jugador ve el motivo. */
  accountPath: string;
}

/**
 * El estado de la verificación a mano. Al verificar o rechazar se le avisa en la campana, como
 * desde Verificaciones; si el aviso falla, el cambio se queda igual.
 */
export async function setPlayerReview(
  { repository, outbox, accountPath }: ReviewDeps,
  userId: string,
  fields: { status: string; reason: string },
  actor: string,
  now: Date,
): Promise<Result<"invalid" | "reason_required" | "no_ranks" | "tracker_taken">> {
  if (!isRankReviewStatus(fields.status)) return { ok: false, error: "invalid" };
  const reason = reviewReason(fields.status, fields.reason);
  if (reason === "invalid" || reason === "reason_required") return { ok: false, error: reason };
  const outcome = await repository.setReview(userId, fields.status, reason, actor);
  if (outcome !== "saved") return { ok: false, error: outcome };
  if (fields.status !== "pending") {
    await outbox
      .notifyUser(userId, {
        key: `rank_admin:${now.toISOString()}`,
        kind: fields.status === "verified" ? "rank_verified" : "rank_rejected",
        data: {},
        linkPath: accountPath,
      })
      .catch((error: unknown) => console.error("The rank review notice failed", error));
  }
  return { ok: true };
}

export async function addPlayerNote(
  repository: PlayerAdminRepository,
  userId: string,
  raw: string,
  author: string,
): Promise<Result<"invalid_note">> {
  const body = parseNote(raw);
  if (!body) return { ok: false, error: "invalid_note" };
  await repository.addNote(userId, body, author);
  return { ok: true };
}

/** Cada uno borra las suyas; el superadmin, cualquiera. */
export async function deletePlayerNote(
  repository: PlayerAdminRepository,
  userId: string,
  noteId: number,
  staff: { email: string; role: AdminRole | undefined },
): Promise<Result<"note_not_deleted">> {
  const author = staff.role === "superadmin" ? null : staff.email;
  return (await repository.deleteNote(userId, noteId, author))
    ? { ok: true }
    : { ok: false, error: "note_not_deleted" };
}

/**
 * Veta a un jugador de los torneos y se lo dice en la campana con el motivo; si el aviso falla, el
 * veto se queda igual. `endsAt` null: hasta que el staff lo quite.
 */
export async function banPlayer(
  { repository, outbox, tournamentsPath }: BanDeps,
  userId: string,
  fields: { reason: string; endsAt: string | null },
  actor: string,
  now: Date,
): Promise<Result<"invalid_ban_reason" | "invalid_ban_end" | "not_found">> {
  const reason = parseBanReason(fields.reason);
  if (!reason) return { ok: false, error: "invalid_ban_reason" };
  const { endsAt } = fields;
  if (endsAt && new Date(endsAt).getTime() <= now.getTime()) {
    return { ok: false, error: "invalid_ban_end" };
  }
  const outcome = await repository.setBan(userId, reason, endsAt, actor);
  if (outcome !== "saved") return { ok: false, error: outcome };
  await outbox
    .notifyUser(userId, {
      key: `tournament_ban:${now.toISOString()}`,
      kind: "tournament_ban",
      data: { message: reason },
      linkPath: tournamentsPath,
    })
    .catch((error: unknown) => console.error("The tournament ban notice failed", error));
  return { ok: true };
}

export async function liftPlayerBan(
  repository: PlayerAdminRepository,
  userId: string,
  actor: string,
): Promise<Result<"ban_not_found">> {
  return (await repository.liftBan(userId, actor)) === "saved"
    ? { ok: true }
    : { ok: false, error: "ban_not_found" };
}

/** Borrar la cuenta entera (y con ella todo lo suyo) es solo del superadmin. */
export async function deletePlayer(
  remover: PlayerAccountRemover,
  role: AdminRole | undefined,
  userId: string,
): Promise<Result<"forbidden">> {
  if (role !== "superadmin") return { ok: false, error: "forbidden" };
  await remover.deleteAccount(userId);
  return { ok: true };
}
