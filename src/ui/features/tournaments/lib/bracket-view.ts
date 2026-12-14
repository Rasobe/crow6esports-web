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
