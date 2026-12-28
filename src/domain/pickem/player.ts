import { isSeriesLocked, isValidScore, type PickemSeries } from "./pickem-series";
import type { GroupPick } from "./pickem-stage";
import type { SeriesPick } from "./scoring";

/** Quien juega, tal como lo devuelve Discord o Google al entrar. */
export interface PlayerIdentity {
  userId: string;
  /** Su nombre en Discord; null si solo se sabe el de Google, que es el real y no se enseña. */
  displayName: string | null;
  avatarUrl: string | null;
}

export interface PlayerProfile extends PlayerIdentity {
  displayName: string;
  /** Aceptación de las bases y de tener 14 años o más. */
  acceptedTermsAt: string;
  publicId: string;
}

export type PlayerPick = SeriesPick & { points: number | null };

export type PlayerGroupPick = GroupPick & { points: number | null };

export type PredictionError = "locked" | "teams_missing" | "invalid_winner" | "invalid_score";

type PredictableSeries = Pick<
  PickemSeries,
  "teamAId" | "teamBId" | "bestOf" | "status" | "startsAt"
>;

/**
 * Las mismas reglas que comprueba la base de datos, antes de llamarla: la serie sigue abierta,
 * el ganador juega esa serie y el marcador es uno final de su formato que le da la victoria.
 */
export function validatePrediction(
  series: PredictableSeries,
  pick: Omit<SeriesPick, "seriesId">,
  now: Date,
): PredictionError | null {
  if (isSeriesLocked(series, now)) return "locked";
  if (!series.teamAId || !series.teamBId) return "teams_missing";
  if (pick.winnerId !== series.teamAId && pick.winnerId !== series.teamBId) {
    return "invalid_winner";
  }
  const aWins = pick.winnerId === series.teamAId;
  const fitsWinner = aWins ? pick.scoreA > pick.scoreB : pick.scoreB > pick.scoreA;
  if (!isValidScore(series.bestOf, pick) || !fitsWinner) return "invalid_score";
  return null;
}

export interface LeaderboardEntry {
  displayName: string;
  /** Enlace a su perfil público; null para la IA. */
  publicId: string | null;
  /** Avatar de Discord tal como se guardó; null para la IA o sin avatar. */
  avatarUrl: string | null;
  isAi: boolean;
  points: number;
  hits: number;
  picks: number;
}

export type RankedEntry = LeaderboardEntry & { rank: number };

/** Puesto deportivo: los empatados a puntos y aciertos comparten puesto (1, 2, 2, 4). */
export function rankLeaderboard(entries: readonly LeaderboardEntry[]): RankedEntry[] {
  const sorted = [...entries].sort(
    (a, b) => b.points - a.points || b.hits - a.hits || a.displayName.localeCompare(b.displayName),
  );
  return sorted
    .map((entry, index) => {
      const previous = sorted[index - 1];
      const tied = previous && previous.points === entry.points && previous.hits === entry.hits;
      return { ...entry, rank: tied ? 0 : index + 1 };
    })
    .map((entry, index, ranked) => {
      if (entry.rank !== 0) return entry;
      let back = index - 1;
      while (ranked[back]!.rank === 0) back--;
      return { ...entry, rank: ranked[back]!.rank };
    });
}

/**
 * Puntos de ventaja (o de desventaja, en negativo) sobre la IA. `null` si falta cualquiera de los
 * dos en el ranking.
 */
export function pointsAgainstAi(
  entries: readonly LeaderboardEntry[],
  displayName: string,
): number | null {
  const ai = entries.find((entry) => entry.isAi);
  const own = entries.find((entry) => !entry.isAi && entry.displayName === displayName);
  return ai && own ? own.points - ai.points : null;
}

/**
 * Nombre a proponer: el global de Discord si lo hay; si no, el de usuario. Con Google enlazado, los
 * demás campos pueden traer el nombre y los apellidos reales: solo vale el global de Discord.
 */
export function displayNameFrom(
  metadata: Record<string, unknown>,
  providers: readonly string[],
): string | null {
  const candidates = [
    (metadata.custom_claims as Record<string, unknown> | undefined)?.global_name,
    ...(providers.includes("google")
      ? []
      : [metadata.full_name, metadata.name, metadata.user_name]),
  ];
  const name = candidates.find(
    (value): value is string => typeof value === "string" && value.trim() !== "",
  );
  return name ? name.trim().slice(0, 64) : null;
}

/** Con qué se puede entrar como jugador. */
export const SIGN_IN_PROVIDERS = ["discord", "google"] as const;
export type SignInProvider = (typeof SIGN_IN_PROVIDERS)[number];

/**
 * La cuenta solo se borra entera si es exclusiva de jugador. Supabase enlaza Google a una
 * cuenta existente con el mismo email (la del panel, por ejemplo): en ese caso se borran los
 * datos de jugador y la cuenta sigue viva para lo demás.
 */
export function isPickemOnlyAccount(providers: readonly string[]): boolean {
  return (
    providers.length > 0 &&
    providers.every((provider) => (SIGN_IN_PROVIDERS as readonly string[]).includes(provider))
  );
}
