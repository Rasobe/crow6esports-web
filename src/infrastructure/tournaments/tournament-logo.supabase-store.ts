import type { SupabaseClient } from "@supabase/supabase-js";
import type { TournamentLogo, TournamentLogoStore } from "@/domain/tournaments/tournament-logo";

const BUCKET = "tournament-logos";

const logoPath = (fileName: string) => `/api/tournaments/logos/${fileName}`;

export interface TournamentLogoRow {
  /** Faltan si no está su migración. */
  logo_file?: string | null;
  sponsor_name?: string | null;
  sponsor_logo_file?: string | null;
  sponsored_logo_file?: string | null;
}

export function toTournamentLogo(row: TournamentLogoRow): TournamentLogo | null {
  if (!row.logo_file) return null;
  const baseUrl = logoPath(row.logo_file);
  if (!row.sponsor_name || !row.sponsor_logo_file || !row.sponsored_logo_file) {
    return { url: baseUrl, baseUrl, sponsor: null };
  }
  return {
    url: logoPath(row.sponsored_logo_file),
    baseUrl,
    sponsor: { name: row.sponsor_name, logoUrl: logoPath(row.sponsor_logo_file) },
  };
}

/** Bucket privado: solo el servidor, con la clave de servicio, escribe y lee. */
export function createSupabaseTournamentLogoStore(client: SupabaseClient): TournamentLogoStore {
  return {
    async save(fileName, bytes) {
      const { error } = await client.storage
        .from(BUCKET)
        .upload(fileName, bytes, { contentType: "image/png" });
      if (error) throw new Error(`Could not save the tournament logo: ${error.message}`);
    },
    async read(fileName) {
      const { data, error } = await client.storage.from(BUCKET).download(fileName);
      return error ? null : data;
    },
  };
}
