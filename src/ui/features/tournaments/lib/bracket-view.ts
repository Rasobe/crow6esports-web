import type { SeriesSide } from "@/domain/brackets/series";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Translate } from "@/ui/i18n";

export interface RoundView {
  /** Para el ancla a la que llevan los botones de ronda. */
  id: string;
  title: string;
  matches: TournamentMatch[];
}

export interface BracketSection {
  id: "upper" | "lower";
  rounds: RoundView[];
}

export interface BracketPlace {
  /** Altura en el dibujo, en filas desde arriba. */
  row: number;
  /** Filas hasta el partido siguiente (negativo si sube); null si no lleva a ninguno. */
  drop: number | null;
  /** Le llega la línea de algún partido anterior. */
  isFed: boolean;
}

/**
 * Coloca los partidos como un árbol: cada uno a media altura entre los que lo alimentan. Solo
 * mira dentro del bloque, así que lo que llega del otro cuadro no mueve nada.
 */
export function layoutRounds(rounds: readonly RoundView[]): {
  rows: number;
  places: Map<string, BracketPlace>;
} {
  const matches = rounds.flatMap((round) => round.matches);
  const ids = new Set(matches.map((match) => match.id));
  const [final, reset] = matches.filter((match) => match.side === "final");
  const nextOf = new Map<string, string>();
  const feeders = new Map<string, TournamentMatch[]>();
  for (const match of matches) {
    // A la segunda final se llega desde la primera, aunque no la alimente
    const next = match === final && reset ? reset.id : match.winnerTo?.seriesId;
    if (!next || !ids.has(next)) continue;
    nextOf.set(match.id, next);
    feeders.set(next, [...(feeders.get(next) ?? []), match]);
  }

  const rowOf = new Map<string, number>();
  let rows = 0;
  const place = (match: TournamentMatch): number => {
    const from = (feeders.get(match.id) ?? [])
      .toSorted((a, b) => (a.winnerTo?.slot ?? "").localeCompare(b.winnerTo?.slot ?? ""))
      .map(place);
    const row = from.length > 0 ? (from[0]! + from.at(-1)!) / 2 : rows++;
    rowOf.set(match.id, row);
    return row;
  };
  matches.filter((match) => !nextOf.has(match.id)).forEach(place);

  const places = new Map(
    [...rowOf].map(([id, row]): [string, BracketPlace] => {
      const next = nextOf.get(id);
      return [id, { row, drop: next ? rowOf.get(next)! - row : null, isFed: feeders.has(id) }];
    }),
  );
  return { rows, places };
}

/** Las últimas rondas tienen nombre propio según lo que falte para la final. */
const NAMED_ROUNDS = ["final", "semifinals", "quarterfinals", "round_of_16"];

export function groupRounds(matches: readonly TournamentMatch[]): TournamentMatch[][] {
  const rounds = new Map<number, TournamentMatch[]>();
  for (const match of matches) rounds.set(match.round, [...(rounds.get(match.round) ?? []), match]);
  return [...rounds.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, ofRound]) => ofRound.sort((a, b) => a.position - b.position));
}

/**
 * El cuadro en uno o dos bloques. La final cierra el superior: en doble eliminación hay además
 * uno inferior, y las rondas se numeran porque "semifinal" sería ambiguo.
 */
export function bracketSections(
  matches: readonly TournamentMatch[],
  t: Translate,
): BracketSection[] {
  const roundsOf = (side: SeriesSide) =>
    groupRounds(matches.filter((match) => match.side === side));
  const upper = roundsOf("upper");
  const lower = roundsOf("lower");
  const finals = roundsOf("final");
  if (finals.length === 0) return [];
  const isDouble = lower.length > 0;

  const numbered = (index: number) => t("rounds.n", { n: index + 1 });
  const upperTitle = (index: number) => {
    if (isDouble) return index === upper.length - 1 ? t("rounds.upper_final") : numbered(index);
    const name = NAMED_ROUNDS[upper.length - index];
    return name ? t(`rounds.${name}`) : numbered(index);
  };
  const finalTitle = (index: number) => {
    if (index > 0) return t("rounds.reset");
    return t(isDouble ? "rounds.grand_final" : "rounds.final");
  };
  const toRounds = (
    prefix: string,
    rounds: TournamentMatch[][],
    titleOf: (index: number) => string,
  ): RoundView[] =>
    rounds.map((ofRound, index) => ({
      id: `${prefix}-${index + 1}`,
      title: titleOf(index),
      matches: ofRound,
    }));

  const sections: BracketSection[] = [
    {
      id: "upper",
      rounds: [...toRounds("upper", upper, upperTitle), ...toRounds("final", finals, finalTitle)],
    },
  ];
  if (isDouble) {
    const lowerTitle = (index: number) =>
      index === lower.length - 1 ? t("rounds.lower_final") : numbered(index);
    sections.push({ id: "lower", rounds: toRounds("lower", lower, lowerTitle) });
  }
  return sections;
}

/** "Semifinales", "Cuadro inferior · Ronda 2" o "Fase suiza · Grupo A · Ronda 3". */
export function matchRoundTitle(
  match: TournamentMatch,
  matches: readonly TournamentMatch[],
  t: Translate,
): string {
  if (match.side === "swiss") {
    const hasGroups = matches.some((item) => item.groupIndex > 0);
    const group = hasGroups ? [t("swiss.group", { letter: "AB".charAt(match.groupIndex) })] : [];
    return [t("swiss.title"), ...group, t("rounds.n", { n: match.round })].join(" · ");
  }
  const sections = bracketSections(matches, t);
  const isDouble = sections.length > 1;
  for (const section of sections) {
    const round = section.rounds.find((item) => item.matches.some(({ id }) => id === match.id));
    if (!round) continue;
    return isDouble && match.side !== "final"
      ? `${t(`bracket.${section.id}`)} · ${round.title}`
      : round.title;
  }
  return "";
}
