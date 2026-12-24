import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  isValidTournamentLogo,
  SPONSOR_NAME_MAX,
  type TournamentLogoFiles,
  type TournamentLogoStore,
} from "@/domain/tournaments/tournament-logo";

export interface TournamentLogoUpload {
  logo: Uint8Array;
  sponsor: { name: string; logo: Uint8Array; composed: Uint8Array } | null;
}

export type TournamentLogoResult = { ok: true } | { ok: false; error: "invalid_logo" };

interface Deps {
  repository: Pick<TournamentAdminRepository, "updateLogo">;
  store: Pick<TournamentLogoStore, "save">;
  /** Un nombre nuevo para cada fichero: así se puede cachear para siempre. */
  createFileName: () => string;
}

/** Sustituye el logo del torneo entero: sin `sponsor`, el patrocinador que hubiera desaparece. */
export async function saveTournamentLogo(
  { repository, store, createFileName }: Deps,
  tournament: Pick<Tournament, "id">,
  { logo, sponsor }: TournamentLogoUpload,
): Promise<TournamentLogoResult> {
  const name = sponsor?.name.trim() ?? "";
  const images = sponsor ? [logo, sponsor.logo, sponsor.composed] : [logo];
  const isNamed = !sponsor || (name.length > 0 && name.length <= SPONSOR_NAME_MAX);
  if (!isNamed || !images.every(isValidTournamentLogo)) return { ok: false, error: "invalid_logo" };

  const save = async (bytes: Uint8Array): Promise<string> => {
    const fileName = createFileName();
    await store.save(fileName, bytes);
    return fileName;
  };
  const files: TournamentLogoFiles = {
    logo: await save(logo),
    sponsor: sponsor && {
      name,
      logo: await save(sponsor.logo),
      composed: await save(sponsor.composed),
    },
  };
  await repository.updateLogo(tournament.id, files);
  return { ok: true };
}
