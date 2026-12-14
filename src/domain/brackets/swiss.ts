import type { BestOf, Series } from "./series";

/** Victorias para pasar y derrotas para quedar fuera de una fase suiza. */
export interface SwissRules {
  wins: number;
  losses: number;
}

/** El formato de las RLCS: pasa quien llega a 3 victorias, cae quien suma 3 derrotas. */
export const DEFAULT_SWISS_RULES: SwissRules = { wins: 3, losses: 3 };

export type SwissStatus = "alive" | "advanced" | "eliminated";

export interface SwissRecord {
  teamId: string;
  seed: number;
  wins: number;
  losses: number;
  /** Partidas ganadas menos perdidas en el suizo. */
  gameDiff: number;
  /** Rivales ya enfrentados, en orden de ronda. */
  opponents: string[];
  status: SwissStatus;
}

type SeededTeam = { id: string; seed: number; isOut?: boolean };

const statusOf = (wins: number, losses: number, rules: SwissRules): SwissStatus =>
  wins >= rules.wins ? "advanced" : losses >= rules.losses ? "eliminated" : "alive";

/**
 * Orden de la tabla: más victorias, menos derrotas, mejor diferencia de partidas y, al final, el
 * seed. Es también el orden de los clasificados para el seed de playoffs.
 */
const compareRecords = (a: SwissRecord, b: SwissRecord) =>
  b.wins - a.wins || a.losses - b.losses || b.gameDiff - a.gameDiff || a.seed - b.seed;

/** Balance de cada equipo con las series terminadas del suizo, ya ordenado como la tabla. */
export function swissStandings(
  teams: readonly SeededTeam[],
  series: readonly Series[],
  rules: SwissRules,
): SwissRecord[] {
  const records = new Map<string, SwissRecord>(
    teams.map((team) => [
      team.id,
      {
        teamId: team.id,
        seed: team.seed,
        wins: 0,
        losses: 0,
        gameDiff: 0,
        opponents: [],
        status: "alive",
      },
    ]),
  );
  const out = new Set(teams.filter((team) => team.isOut).map((team) => team.id));
  const played = [...series].sort((a, b) => a.round - b.round || a.position - b.position);
  for (const item of played) {
    const a = item.teamAId ? records.get(item.teamAId) : undefined;
    const b = item.teamBId ? records.get(item.teamBId) : undefined;
    // Descanso: una serie terminada sin rival cuenta como victoria
    if (a && !item.teamBId && item.winnerId === a.teamId) a.wins++;
    if (!a || !b) continue;
    a.opponents.push(b.teamId);
    b.opponents.push(a.teamId);
    if (item.status !== "finished" || item.scoreA === null || item.scoreB === null) continue;
    const [winner, loser] = item.winnerId === a.teamId ? [a, b] : [b, a];
    winner.wins++;
    loser.losses++;
    a.gameDiff += item.scoreA - item.scoreB;
    b.gameDiff += item.scoreB - item.scoreA;
  }
  return [...records.values()]
    .map((record) => ({
      ...record,
      status: out.has(record.teamId)
        ? ("eliminated" as const)
        : statusOf(record.wins, record.losses, rules),
    }))
    .sort(compareRecords);
}

/** Última ronda generada; 0 si todavía no hay ninguna. */
export const lastSwissRound = (series: readonly Series[]) =>
  series.reduce((last, item) => Math.max(last, item.round), 0);

/** Clasificados en el orden de seed para playoffs. */
export const swissQualified = (standings: readonly SwissRecord[]) =>
  standings.filter((record) => record.status === "advanced");

export type SwissRoundError =
  "not_enough_teams" | "round_unfinished" | "swiss_finished" | "odd_teams";

/**
 * Se puede generar la siguiente ronda cuando la anterior está entera jugada y queda algún equipo
 * vivo. Devuelve el motivo si no.
 */
export function swissRoundBlocker(
  series: readonly Series[],
  standings: readonly SwissRecord[],
): SwissRoundError | null {
  if (standings.length < 2) return "not_enough_teams";
  const last = lastSwissRound(series);
  if (series.some((item) => item.round === last && item.status !== "finished")) {
    return "round_unfinished";
  }
  const alive = standings.filter((record) => record.status === "alive");
  if (alive.length === 0) return "swiss_finished";
  if (alive.length % 2 !== 0) return "odd_teams";
  return null;
}

type Pair = [string, string];

/**
 * Empareja una lista ordenada por seed: el primero contra el último posible. Prueba primero sin
 * repetir rival y, si no hay forma, lo permite.
 */
function pairPool(pool: readonly SwissRecord[], allowRematch: boolean): Pair[] | null {
  if (pool.length === 0) return [];
  const [first, ...rest] = pool;
  for (let index = rest.length - 1; index >= 0; index--) {
    const rival = rest[index];
    if (!allowRematch && first.opponents.includes(rival.teamId)) continue;
    const remaining = rest.filter((_, other) => other !== index);
    const pairs = pairPool(remaining, allowRematch);
    if (pairs) return [[first.teamId, rival.teamId], ...pairs];
  }
  return null;
}

const recordKey = (record: SwissRecord) => `${record.wins}-${record.losses}`;

/**
 * Cruces de la siguiente ronda: los equipos vivos se agrupan por balance y, dentro de cada grupo
 * y por seed, juega el mejor contra el peor sin repetir rival. Un grupo impar baja a su peor seed
 * al grupo siguiente. El equipo A de cada serie es el de mejor seed. Null si sobran equipos.
 */
export function pairSwissRound(standings: readonly SwissRecord[]): Pair[] | null {
  const alive = standings.filter((record) => record.status === "alive");
  const pools = new Map<string, SwissRecord[]>();
  for (const record of [...alive].sort(compareRecordsForPools)) {
    const key = recordKey(record);
    pools.set(key, [...(pools.get(key) ?? []), record]);
  }

  const pairs: Pair[] = [];
  let floaters: SwissRecord[] = [];
  for (const pool of pools.values()) {
    const bySeed = [...pool].sort((a, b) => a.seed - b.seed);
    const members = [...floaters, ...bySeed];
    floaters = members.length % 2 === 0 ? [] : [members.pop()!];
    const paired = pairPool(members, false) ?? pairPool(members, true);
    if (!paired) return null;
    pairs.push(...paired);
  }
  return floaters.length === 0 ? pairs : null;
}

/** Grupos de mejor a peor balance: más victorias y, a igualdad, menos derrotas. */
const compareRecordsForPools = (a: SwissRecord, b: SwissRecord) =>
  b.wins - a.wins || a.losses - b.losses;

/** Las series de una ronda suiza a partir de sus cruces, sin hora y con el formato dado. */
export function buildSwissRound(
  eventId: string,
  round: number,
  pairs: readonly Pair[],
  options: { bestOf: BestOf; createId: () => string },
): Series[] {
  return pairs.map(([teamAId, teamBId], position) => ({
    id: options.createId(),
    eventId,
    side: "swiss",
    round,
    position,
    bestOf: options.bestOf,
    teamAId,
    teamBId,
    startsAt: null,
    scoreA: null,
    scoreB: null,
    winnerId: null,
    status: "pending",
    winnerTo: null,
    loserTo: null,
  }));
}

/**
 * Cruces editados a mano: cada equipo vivo aparece exactamente una vez y nadie juega contra sí
 * mismo. Las revanchas se permiten (el admin manda).
 */
export function isValidSwissPairing(
  pairs: readonly Pair[],
  standings: readonly SwissRecord[],
): boolean {
  const alive = standings.filter((record) => record.status === "alive").map((r) => r.teamId);
  const used = pairs.flat();
  return (
    pairs.every(([a, b]) => a !== b) &&
    used.length === alive.length &&
    new Set(used).size === used.length &&
    used.every((id) => alive.includes(id))
  );
}

export interface SwissPoolRecord {
  wins: number;
  losses: number;
}

/**
 * Con qué balance llega cada serie del suizo a su ronda (el de sus dos equipos, que es el mismo
 * salvo cruces corregidos a mano: manda el equipo A). Solo cuentan las rondas anteriores.
 */
export function swissPoolRecords(series: readonly Series[]): Map<string, SwissPoolRecord> {
  const records = new Map<string, SwissPoolRecord>();
  const tally = new Map<string, SwissPoolRecord>();
  const rounds = [...new Set(series.map((item) => item.round))].sort((a, b) => a - b);
  for (const round of rounds) {
    const ofRound = series.filter((item) => item.round === round);
    for (const item of ofRound) {
      const record = (item.teamAId && tally.get(item.teamAId)) || { wins: 0, losses: 0 };
      records.set(item.id, { ...record });
    }
    for (const item of ofRound) {
      if (item.status !== "finished" || !item.winnerId) continue;
      const loserId = item.winnerId === item.teamAId ? item.teamBId : item.teamAId;
      const winner = tally.get(item.winnerId) ?? { wins: 0, losses: 0 };
      tally.set(item.winnerId, { ...winner, wins: winner.wins + 1 });
      if (loserId) {
        const loser = tally.get(loserId) ?? { wins: 0, losses: 0 };
        tally.set(loserId, { ...loser, losses: loser.losses + 1 });
      }
    }
  }
  return records;
}
