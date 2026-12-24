import { imageInfo } from "@/domain/pickem/team-logo";

/** El panel ajusta las imágenes a este tamaño antes de subirlas. */
export const TOURNAMENT_LOGO_MAX_SIDE = 1200;
export const TOURNAMENT_LOGO_MAX_BYTES = 1024 * 1024;
export const SPONSOR_NAME_MAX = 60;

export interface TournamentLogo {
  /** Lo que ve el público: con patrocinador, la imagen que ya lleva su marca dentro. */
  url: string;
  /** El logo del torneo, sin patrocinador. */
  baseUrl: string;
  sponsor: { name: string; logoUrl: string } | null;
}

/** Los ficheros guardados. La marca nunca va suelta: sin logo del torneo no hay patrocinador. */
export interface TournamentLogoFiles {
  logo: string;
  sponsor: { name: string; logo: string; composed: string } | null;
}

export interface TournamentLogoStore {
  save(fileName: string, bytes: Uint8Array): Promise<void>;
  /** Null si no existe. */
  read(fileName: string): Promise<Blob | null>;
}

/** Texto alternativo: el nombre del torneo y, si lo hay, el de la marca que lleva dentro. */
export const tournamentLogoAlt = (name: string, logo: TournamentLogo): string =>
  logo.sponsor ? `${name} · ${logo.sponsor.name}` : name;

export function isValidTournamentLogo(bytes: Uint8Array): boolean {
  if (bytes.length > TOURNAMENT_LOGO_MAX_BYTES) return false;
  const info = imageInfo(bytes);
  return (
    info?.format === "png" &&
    [info.width, info.height].every((side) => side > 0 && side <= TOURNAMENT_LOGO_MAX_SIDE)
  );
}
