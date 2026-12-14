import { seedOrder } from "@/domain/brackets/bracket-builder";

/** Tamaños del modo libre: potencias de 2, sin byes, para que el cuadro se lea de un vistazo. */
export const FREE_SIZES = [4, 8, 16] as const;
export type FreeSize = (typeof FREE_SIZES)[number];

/**
 * Un cuadro de eliminación simple que se rellena en el navegador. Se identifica a cada equipo
 * por su seed en el evento, así el estado cabe en una URL corta.
 */
export interface FreeBracket {
  /** Seeds en el orden de los huecos de la primera ronda (A y B de cada cruce seguidos). */
  order: readonly number[];
  /** Seed del ganador de cada cruce, ronda a ronda; null si aún no se ha decidido. */
  picks: readonly (number | null)[];
}

export interface FreeMatch {
  /** Posición global del cruce en `picks`. */
  index: number;
  round: number;
  a: number | null;
  b: number | null;
  winner: number | null;
}

const isFreeSize = (value: number): value is FreeSize =>
  (FREE_SIZES as readonly number[]).includes(value);

export function newFreeBracket(order: readonly number[]): FreeBracket {
  return { order, picks: Array.from({ length: Math.max(order.length - 1, 0) }, () => null) };
}

/** El cuadro clásico: el mejor seed del campo se cruza con el peor. */
export function seededOrder(seeds: readonly number[]): number[] {
  const field = [...seeds].sort((a, b) => a - b);
  return seedOrder(field.length).map((position) => field[position - 1]!);
}

/** Cruces al azar (Fisher-Yates). El generador se inyecta para poder probarlo. */
export function shuffledOrder(seeds: readonly number[], random: () => number): number[] {
  const order = [...seeds];
  for (let index = order.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [order[index], order[other]] = [order[other]!, order[index]!];
  }
  return order;
}

/** Los cruces ronda a ronda, con los equipos que han llegado según las elecciones. */
export function freeRounds({ order, picks }: FreeBracket): FreeMatch[][] {
  const rounds: FreeMatch[][] = [];
  let entrants: (number | null)[] = [...order];
  let index = 0;

  for (let round = 0; entrants.length > 1; round++) {
    const matches: FreeMatch[] = [];
    for (let slot = 0; slot < entrants.length; slot += 2) {
      const a = entrants[slot] ?? null;
      const b = entrants[slot + 1] ?? null;
      const pick = picks[index] ?? null;
      const winner = pick !== null && (pick === a || pick === b) ? pick : null;
      matches.push({ index, round, a, b, winner });
      index++;
    }
    rounds.push(matches);
    entrants = matches.map((match) => match.winner);
  }
  return rounds;
}

/**
 * Elige el ganador de un cruce. Si cambia, las rondas siguientes que dependían del equipo
 * anterior se vacían: no puede seguir ganando alguien que ya no llega.
 */
export function pickWinner(bracket: FreeBracket, matchIndex: number, seed: number): FreeBracket {
  const match = freeRounds(bracket)
    .flat()
    .find((item) => item.index === matchIndex);
  if (!match || (seed !== match.a && seed !== match.b)) return bracket;

  const picks = [...bracket.picks];
  picks[matchIndex] = seed;
  return normalize({ order: bracket.order, picks });
}

/** Quita las elecciones que ya no son posibles con los equipos que llegan a cada cruce. */
function normalize(bracket: FreeBracket): FreeBracket {
  return {
    order: bracket.order,
    picks: freeRounds(bracket)
      .flat()
      .map((match) => match.winner),
  };
}

export function freeChampion(bracket: FreeBracket): number | null {
  return freeRounds(bracket).at(-1)?.[0]?.winner ?? null;
}

/** El estado en dos parámetros de URL: `o` (orden de seeds) y `w` (ganadores, "-" sin decidir). */
export function encodeFreeBracket({ order, picks }: FreeBracket): { o: string; w: string } {
  return {
    o: order.join("."),
    w: picks.map((pick) => (pick === null ? "-" : String(pick))).join("."),
  };
}

/** Lee el estado de una URL compartida. Null si no encaja con los equipos del evento. */
export function decodeFreeBracket(
  rawOrder: string | null,
  rawPicks: string | null,
  validSeeds: ReadonlySet<number>,
): FreeBracket | null {
  if (!rawOrder) return null;
  const order = rawOrder.split(".").map(Number);
  const distinct = new Set(order);
  const valid =
    isFreeSize(order.length) &&
    distinct.size === order.length &&
    order.every((seed) => Number.isInteger(seed) && validSeeds.has(seed));
  if (!valid) return null;

  const picks = (rawPicks ?? "")
    .split(".")
    .slice(0, order.length - 1)
    .map((value) => (value === "-" || value === "" ? null : Number(value)))
    .map((value) => (value !== null && Number.isInteger(value) ? value : null));
  const padded = [...picks, ...Array.from({ length: order.length - 1 - picks.length }, () => null)];
  return normalize({ order, picks: padded });
}
