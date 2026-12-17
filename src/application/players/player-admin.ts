import type { AdminRole } from "@/domain/admin/admin-access";
import { DEFAULT_PAGE_SIZE } from "@/domain/admin/pagination";
import type { MmrCutoffs } from "@/domain/players/mmr-ranks";
import type { NotificationOutbox } from "@/domain/players/notification";
import {
  isPlayerStatusFilter,
  parsePlayerProfile,
  parseRankForm,
  PLAYER_SEARCH_MAX,
  reviewReason,
  type PlayerProfileError,
} from "@/domain/players/player-admin";
import type { PlayerAdminRepository } from "@/domain/players/player-admin.repository";
import { isRankReviewStatus } from "@/domain/players/rank-review";
import type { PlayerAccountRemover } from "@/domain/pickem/player.repository";

/** Lo que llega por la URL del listado, ya saneado. */
export function toPlayerSearch(params: {
  q?: string | null;
  status?: string | null;
  page?: string | null;
}) {
  const page = Number.parseInt(params.page ?? "", 10);
  return {
    query: (params.q ?? "").trim().slice(0, PLAYER_SEARCH_MAX),
    status: isPlayerStatusFilter(params.status) ? params.status : "all",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    pageSize: DEFAULT_PAGE_SIZE,
  } as const;
}

export const searchAdminPlayers = (
  repository: PlayerAdminRepository,
  search: ReturnType<typeof toPlayerSearch>,
) => repository.search(search);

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
