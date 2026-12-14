import type { BracketFormat, BestOf, BracketSide, Series, SeriesSlot } from "./series";

export interface BracketTeam {
  id: string;
  seed: number;
  /** Descalificado: en el suizo no se le vuelve a emparejar ni se clasifica. */
  isOut?: boolean;
}

export interface BracketOptions {
  format: BracketFormat;
  bestOf: Record<BracketSide, BestOf>;
  createId: () => string;
}

type Outcome = "winner" | "loser";

type Source =
  | { kind: "team"; teamId: string }
  | { kind: "bye" }
  | { kind: "series"; key: string; outcome: Outcome };

interface Template {
  key: string;
  side: BracketSide;
  round: number;
  position: number;
  slots: [Source, Source];
}

const BYE: Source = { kind: "bye" };
const from = (key: string, outcome: Outcome): Source => ({ kind: "series", key, outcome });
const upperKey = (round: number, position: number) => `U${round}-${position}`;
const lowerKey = (round: number, position: number) => `L${round}-${position}`;
const FINAL_KEY = "F";

/** Orden clásico de cabezas de serie: el 1 se cruza con el último y no ve al 2 hasta la final. */
export function seedOrder(size: number): number[] {
  if (size <= 1) return [1];
  const half = seedOrder(size / 2);
  return half.flatMap((seed) => [seed, size + 1 - seed]);
}

const nextPowerOfTwo = (value: number) => 2 ** Math.ceil(Math.log2(value));

function upperTemplates(teams: readonly BracketTeam[], size: number): Template[] {
  const bySeed = new Map(teams.map((team) => [team.seed, team.id]));
  const seedSource = (seed: number): Source => {
    const teamId = bySeed.get(seed);
    return teamId ? { kind: "team", teamId } : BYE;
  };
  const order = seedOrder(size);
  const rounds = Math.log2(size);
  const templates: Template[] = [];

  for (let round = 1; round <= rounds; round++) {
    const count = size / 2 ** round;
    for (let position = 0; position < count; position++) {
      const slots: [Source, Source] =
        round === 1
          ? [seedSource(order[2 * position]!), seedSource(order[2 * position + 1]!)]
          : [
              from(upperKey(round - 1, 2 * position), "winner"),
              from(upperKey(round - 1, 2 * position + 1), "winner"),
            ];
      templates.push({ key: upperKey(round, position), side: "upper", round, position, slots });
    }
  }
  return templates;
}

/**
 * El lower alterna dos tipos de ronda: en las pares entran los que caen del upper (en orden
 * inverso, para que no se repitan cruces pronto) y en las impares se enfrentan los que siguen.
 */
function lowerTemplates(size: number): Template[] {
  const upperRounds = Math.log2(size);
  const templates: Template[] = [];
  const push = (round: number, position: number, slots: [Source, Source]) =>
    templates.push({ key: lowerKey(round, position), side: "lower", round, position, slots });

  for (let position = 0; position < size / 4; position++) {
    push(1, position, [
      from(upperKey(1, 2 * position), "loser"),
      from(upperKey(1, 2 * position + 1), "loser"),
    ]);
  }

  for (let step = 1; step < upperRounds; step++) {
    const dropCount = size / 2 ** (step + 1);
    for (let position = 0; position < dropCount; position++) {
      push(2 * step, position, [
        from(lowerKey(2 * step - 1, position), "winner"),
        from(upperKey(step + 1, dropCount - 1 - position), "loser"),
      ]);
    }

    if (step === upperRounds - 1) break;
    for (let position = 0; position < dropCount / 2; position++) {
      push(2 * step + 1, position, [
        from(lowerKey(2 * step, 2 * position), "winner"),
        from(lowerKey(2 * step, 2 * position + 1), "winner"),
      ]);
    }
  }
  return templates;
}

function bracketTemplates(teams: readonly BracketTeam[], format: BracketFormat): Template[] {
  const size = nextPowerOfTwo(teams.length);
  const upper = upperTemplates(teams, size);
  const upperFinal = upper.at(-1)!;

  if (format === "single_elim") {
    return [...upper.slice(0, -1), { ...upperFinal, side: "final", round: 1, position: 0 }];
  }

  const lower = lowerTemplates(size);
  const lowerFinal = lower.at(-1)!;
  return [
    ...upper,
    ...lower,
    {
      key: FINAL_KEY,
      side: "final",
      round: 1,
      position: 0,
      slots: [from(upperFinal.key, "winner"), from(lowerFinal.key, "winner")],
    },
  ];
}

/**
 * Quita las series con bye: quien no tiene rival pasa directo y el hueco del perdedor queda
 * vacío. Devuelve de dónde viene de verdad cada plaza, saltando las series eliminadas.
 */
function createResolver(templates: readonly Template[]) {
  const byKey = new Map(templates.map((template) => [template.key, template]));
  const memo = new Map<string, Source>();

  const resolveSource = (source: Source): Source =>
    source.kind === "series" ? resolveOutput(source.key, source.outcome) : source;

  const resolveSlots = (template: Template): [Source, Source] => [
    resolveSource(template.slots[0]),
    resolveSource(template.slots[1]),
  ];

  function resolveOutput(key: string, outcome: Outcome): Source {
    const memoKey = `${key}:${outcome}`;
    const cached = memo.get(memoKey);
    if (cached) return cached;

    const [a, b] = resolveSlots(byKey.get(key)!);
    const hasBye = a.kind === "bye" || b.kind === "bye";
    const result = !hasBye
      ? from(key, outcome)
      : outcome === "loser"
        ? BYE
        : a.kind === "bye"
          ? b
          : a;
    memo.set(memoKey, result);
    return result;
  }

  return { resolveSlots };
}

/** Rondas y posiciones seguidas tras quitar las series con bye: la primera ronda real es la 1. */
function compactRounds(series: Series[]): void {
  for (const side of ["upper", "lower", "final"] as const) {
    const ofSide = series.filter((item) => item.side === side);
    const rounds = [...new Set(ofSide.map((item) => item.round))].sort((a, b) => a - b);
    for (const [index, round] of rounds.entries()) {
      ofSide
        .filter((item) => item.round === round)
        .sort((a, b) => a.position - b.position)
        .forEach((item, position) => {
          item.round = index + 1;
          item.position = position;
        });
    }
  }
}

/** Genera todas las series del cuadro con sus equipos iniciales y a dónde va cada resultado. */
export function buildBracket(
  eventId: string,
  teams: readonly BracketTeam[],
  { format, bestOf, createId }: BracketOptions,
): Series[] {
  const minTeams = format === "double_elim" ? 4 : 2;
  if (teams.length < minTeams) throw new Error(`A ${format} bracket needs ${minTeams} teams`);

  const templates = bracketTemplates(teams, format);
  const { resolveSlots } = createResolver(templates);
  const real = templates
    .map((template) => ({ template, slots: resolveSlots(template) }))
    .filter(({ slots }) => slots.every((slot) => slot.kind !== "bye"));

  const ids = new Map(real.map(({ template }) => [template.key, createId()]));
  const series: Series[] = real.map(({ template }) => ({
    id: ids.get(template.key)!,
    eventId,
    side: template.side,
    round: template.round,
    position: template.position,
    bestOf: bestOf[template.side],
    teamAId: null,
    teamBId: null,
    startsAt: null,
    scoreA: null,
    scoreB: null,
    winnerId: null,
    status: "pending",
    winnerTo: null,
    loserTo: null,
  }));
  const byId = new Map(series.map((item) => [item.id, item]));

  for (const { template, slots } of real) {
    const target = byId.get(ids.get(template.key)!)!;
    slots.forEach((source, index) => {
      const slot: SeriesSlot = index === 0 ? "a" : "b";
      if (source.kind === "team") {
        target[slot === "a" ? "teamAId" : "teamBId"] = source.teamId;
      } else if (source.kind === "series") {
        const feeder = byId.get(ids.get(source.key)!)!;
        feeder[source.outcome === "winner" ? "winnerTo" : "loserTo"] = {
          seriesId: target.id,
          slot,
        };
      }
    });
  }

  compactRounds(series);
  return series;
}
