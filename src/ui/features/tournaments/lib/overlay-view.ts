import type { BracketSection } from "./bracket-view";

/** Más partidos en una columna no se leen en una retransmisión. */
const MAX_MATCHES = 8;

/** `upper` o `lower` para enseñar solo ese cuadro; cualquier otra cosa, todo. */
export const visibleSections = (
  sections: readonly BracketSection[],
  view: string | null,
): BracketSection[] => {
  const only = sections.filter((section) => section.id === view);
  return (only.length > 0 ? only : [...sections]).map(trimRounds);
};

/** En un cuadro grande quita las primeras rondas ya jugadas, para que el resto se vea mayor. */
function trimRounds(section: BracketSection): BracketSection {
  const { rounds } = section;
  let from = 0;
  while (
    from < rounds.length - 1 &&
    rounds[from]!.matches.length > MAX_MATCHES &&
    rounds[from]!.matches.every((match) => match.status === "finished")
  ) {
    from++;
  }
  return { ...section, rounds: rounds.slice(from) };
}
