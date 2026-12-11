import type { PickemTeam } from "./pickem-event";
import type { PickemSeries } from "./pickem-series";
import type { RankedEntry } from "./player";

export interface PublishOptions {
  /** Avisa a quien sigue el Pick'em (en Discord, mencionando su rol). */
  ping?: boolean;
}

/** Puerto: dónde se publican los avisos del Pick'em (hoy, un canal de Discord). */
export interface PickemAnnouncer {
  publish(message: string, options?: PublishOptions): Promise<void>;
}

const MADRID = "Europe/Madrid";
const madridDay = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: MADRID }).format(date);
const madridTime = (iso: string) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: MADRID, hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );

const isToday = (iso: string | null, now: Date) =>
  iso !== null && madridDay(new Date(iso)) === madridDay(now);

type Names = ReadonlyMap<string, string>;
const nameOf = (names: Names, id: string | null) => names.get(id ?? "") ?? "Por decidir";

export const teamNames = (teams: readonly Pick<PickemTeam, "id" | "name">[]): Names =>
  new Map(teams.map((team) => [team.id, team.name]));

/** Las series de hoy que aún se pueden predecir, por hora. */
export function todaysOpenSeries(series: readonly PickemSeries[], now: Date): PickemSeries[] {
  return series
    .filter(
      (item) =>
        item.status === "pending" &&
        item.teamAId !== null &&
        item.teamBId !== null &&
        isToday(item.startsAt, now) &&
        new Date(item.startsAt!) > now,
    )
    .sort((a, b) => a.startsAt!.localeCompare(b.startsAt!));
}

export function formatMatchdayAnnouncement(input: {
  eventName: string;
  series: readonly PickemSeries[];
  names: Names;
  url: string;
}): string | null {
  if (input.series.length === 0) return null;
  const lines = input.series.map(
    (item) =>
      `> **${madridTime(item.startsAt!)}** · ${nameOf(input.names, item.teamAId)} vs ${nameOf(input.names, item.teamBId)} (Bo${item.bestOf})`,
  );
  const plural = input.series.length === 1 ? "serie" : "series";
  return [
    `🦅 **Reta a la IA · ${input.eventName}**`,
    `Hoy se juegan ${input.series.length} ${plural}. Cada predicción se cierra a la hora de su serie (hora de España).`,
    "",
    ...lines,
    "",
    `¿Le ganas a la IA? Predice aquí: ${input.url}`,
  ].join("\n");
}

/** Aviso de última hora antes de la primera serie del día. */
export function formatReminder(input: {
  eventName: string;
  first: PickemSeries;
  names: Names;
  url: string;
}): string {
  const { first, names } = input;
  return [
    `⏰ **Últimos minutos para predecir · ${input.eventName}**`,
    `A las **${madridTime(first.startsAt!)}** empieza ${nameOf(names, first.teamAId)} vs ${nameOf(names, first.teamBId)} y se cierra su predicción.`,
    "",
    `Si aún no la has hecho, este es el momento: ${input.url}`,
  ].join("\n");
}

const MEDALS = ["🥇", "🥈", "🥉"];

export function formatDaySummary(input: {
  eventName: string;
  playedToday: readonly PickemSeries[];
  names: Names;
  leaderboard: readonly RankedEntry[];
  dayWinner?: DayWinner | null;
  url: string;
}): string {
  const results = input.playedToday.map((item) => {
    const aWins = item.winnerId === item.teamAId;
    const [winner, loser] = aWins ? [item.teamAId, item.teamBId] : [item.teamBId, item.teamAId];
    const high = Math.max(item.scoreA ?? 0, item.scoreB ?? 0);
    const low = Math.min(item.scoreA ?? 0, item.scoreB ?? 0);
    return `> ${nameOf(input.names, winner)} **${high}-${low}** ${nameOf(input.names, loser)}`;
  });
  const players = input.leaderboard.filter((entry) => !entry.isAi).slice(0, 3);
  const ai = input.leaderboard.find((entry) => entry.isAi);
  const podium = players.map(
    (entry, index) => `${MEDALS[index]} ${entry.displayName} · ${entry.points} pts`,
  );
  const rival = ai
    ? players[0] && players[0].points > ai.points
      ? `La IA va con ${ai.points} pts y ya tiene a alguien por delante. 👀`
      : `La IA manda con ${ai.points} pts. ¿Quién la baja mañana?`
    : null;

  return [
    `📊 **Resumen de la jornada · ${input.eventName}**`,
    ...(results.length > 0 ? ["", "Resultados de hoy:", ...results] : []),
    ...(input.dayWinner
      ? [
          "",
          `⭐ Jugador de la jornada: **${input.dayWinner.names.join(", ")}** con ${input.dayWinner.points} pts`,
        ]
      : []),
    "",
    podium.length > 0 ? "Ranking:" : "Todavía nadie suma puntos.",
    ...podium,
    ...(rival ? ["", rival] : []),
    "",
    `Ranking completo: ${input.url}`,
  ].join("\n");
}

/** Series jugadas hoy (por su hora de inicio); las que no tienen hora no se pueden fechar. */
export function playedToday(series: readonly PickemSeries[], now: Date): PickemSeries[] {
  return series
    .filter((item) => item.status === "finished" && isToday(item.startsAt, now))
    .sort((a, b) => a.startsAt!.localeCompare(b.startsAt!));
}

export interface ScoredPick {
  displayName: string;
  seriesId: string;
  points: number | null;
}

export interface DayWinner {
  names: string[];
  points: number;
}

/**
 * Quién sumó más puntos en las series jugadas hoy (por su hora). Los empatados comparten el
 * título; sin puntos no hay jugador de la jornada.
 */
export function playerOfTheDay(
  series: readonly PickemSeries[],
  picks: readonly ScoredPick[],
  now: Date,
): DayWinner | null {
  const today = new Set(playedToday(series, now).map((item) => item.id));
  const totals = new Map<string, number>();
  for (const pick of picks) {
    if (!today.has(pick.seriesId) || !pick.points) continue;
    totals.set(pick.displayName, (totals.get(pick.displayName) ?? 0) + pick.points);
  }
  const best = Math.max(0, ...totals.values());
  if (best === 0) return null;
  const names = [...totals]
    .filter(([, points]) => points === best)
    .map(([name]) => name)
    .sort();
  return { names, points: best };
}
