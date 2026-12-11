export type ShareMood =
  "leader" | "ahead" | "tie" | "behind" | "starting" | "final_win" | "final_tie" | "final_lose";

/**
 * El tono del mensaje según cómo vas: líder, por delante de la IA, empatado o persiguiéndola.
 * Con el torneo acabado, el balance final contra la IA.
 */
export function shareMood(input: {
  points: number;
  aiPoints: number;
  rank: number;
  finished?: boolean;
}): ShareMood {
  if (input.finished) {
    if (input.points === input.aiPoints) return "final_tie";
    return input.points > input.aiPoints ? "final_win" : "final_lose";
  }
  if (input.points === 0) return "starting";
  if (input.points === input.aiPoints) return "tie";
  if (input.points < input.aiPoints) return "behind";
  return input.rank === 1 ? "leader" : "ahead";
}
