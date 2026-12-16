import type {
  EditableProfile,
  PlayerAccountRepository,
  ProfileDetails,
} from "@/domain/players/player-account.repository";
import { rankForMmr, type MmrCutoffs } from "@/domain/players/mmr-ranks";
import {
  normalizeTrackerUrl,
  parseMmr,
  PLAYLISTS,
  type Playlist,
} from "@/domain/players/rl-profile";

export interface ProfileDetailsInput {
  /** Vacío para quitar el enlace. */
  trackerUrl: string;
  /** El MMR del peak de cada modo; vacío para quitarlo. El rango sale de él. */
  mmr: Partial<Record<Playlist, string>>;
}

export type ProfileDetailsError =
  "no_profile" | "invalid_tracker" | "tracker_required" | "invalid_mmr";

export type ProfileDetailsResult =
  /** submitted: ha cambiado algo que el staff tiene que revisar. */
  { ok: true; submitted: boolean; displayName: string } | { ok: false; error: ProfileDetailsError };

export const getEditableProfile = (repository: PlayerAccountRepository) =>
  repository.getEditableProfile();

function toDetails(
  input: ProfileDetailsInput,
  cutoffs: MmrCutoffs,
): ProfileDetails | ProfileDetailsError {
  const rawUrl = input.trackerUrl.trim();
  const trackerUrl = rawUrl ? normalizeTrackerUrl(rawUrl) : null;
  if (rawUrl && !trackerUrl) return "invalid_tracker";

  const ranks: ProfileDetails["ranks"] = {};
  for (const playlist of PLAYLISTS) {
    const raw = input.mmr[playlist]?.trim();
    if (!raw) continue;
    const mmr = parseMmr(raw);
    if (mmr === null) return "invalid_mmr";
    ranks[playlist] = { rank: rankForMmr(cutoffs, playlist, mmr), mmr };
  }
  // Sin el enlace, el staff no tendría dónde comprobar los peaks
  if (!trackerUrl && Object.keys(ranks).length > 0) return "tracker_required";
  return { trackerUrl, ranks };
}

/** Si lo guardado cambia algo de lo que revisa el staff (el enlace o un peak con su MMR). */
function changesReview(current: EditableProfile, next: ProfileDetails): boolean {
  if (current.trackerUrl !== next.trackerUrl) return true;
  return PLAYLISTS.some((playlist) => {
    const before = current.ranks.find((rank) => rank.playlist === playlist);
    const after = next.ranks[playlist];
    return before?.rank !== after?.rank || (before?.mmr ?? null) !== (after?.mmr ?? null);
  });
}

/** Lo que se verifica son los peaks: solo con el enlace no hay nada que revisar. */
const hasSomethingToReview = ({ ranks }: ProfileDetails) => Object.keys(ranks).length > 0;

export async function updateProfileDetails(
  repository: PlayerAccountRepository,
  input: ProfileDetailsInput,
  /** Los cortes de MMR de cada rango: el jugador solo pone el MMR. */
  cutoffs: MmrCutoffs,
): Promise<ProfileDetailsResult> {
  const details = toDetails(input, cutoffs);
  if (typeof details === "string") return { ok: false, error: details };
  const current = await repository.getEditableProfile();
  if (!current) return { ok: false, error: "no_profile" };
  await repository.saveDetails(details);
  return {
    ok: true,
    submitted: changesReview(current, details) && hasSomethingToReview(details),
    displayName: current.displayName,
  };
}
