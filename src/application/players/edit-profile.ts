import type {
  PlayerAccountRepository,
  ProfileDetails,
} from "@/domain/players/player-account.repository";
import {
  isRlRank,
  normalizeTrackerUrl,
  PLAYLISTS,
  type Playlist,
} from "@/domain/players/rl-profile";

export interface ProfileDetailsInput {
  /** Vacío para quitar el enlace. */
  trackerUrl: string;
  /** Vacío en un modo para quitar su rango. */
  ranks: Partial<Record<Playlist, string>>;
}

export type ProfileDetailsResult =
  { ok: true } | { ok: false; error: "no_profile" | "invalid_tracker" | "invalid_rank" };

export const getEditableProfile = (repository: PlayerAccountRepository) =>
  repository.getEditableProfile();

function toDetails(input: ProfileDetailsInput): ProfileDetails | ProfileDetailsResult {
  const rawUrl = input.trackerUrl.trim();
  const trackerUrl = rawUrl ? normalizeTrackerUrl(rawUrl) : null;
  if (rawUrl && !trackerUrl) return { ok: false, error: "invalid_tracker" };

  const ranks: ProfileDetails["ranks"] = {};
  for (const playlist of PLAYLISTS) {
    const rank = input.ranks[playlist]?.trim();
    if (!rank) continue;
    if (!isRlRank(rank)) return { ok: false, error: "invalid_rank" };
    ranks[playlist] = rank;
  }
  return { trackerUrl, ranks };
}

export async function updateProfileDetails(
  repository: PlayerAccountRepository,
  input: ProfileDetailsInput,
): Promise<ProfileDetailsResult> {
  const details = toDetails(input);
  if ("ok" in details) return details;
  if (!(await repository.getEditableProfile())) return { ok: false, error: "no_profile" };
  await repository.saveDetails(details);
  return { ok: true };
}
