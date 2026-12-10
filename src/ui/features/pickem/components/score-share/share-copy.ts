export type ShareMood = "leader" | "ahead" | "tie" | "behind" | "starting";

/** El tono del mensaje según cómo vas: líder, por delante de la IA, empatado o persiguiéndola. */
export function shareMood(input: { points: number; aiPoints: number; rank: number }): ShareMood {
  if (input.points === 0) return "starting";
  if (input.points === input.aiPoints) return "tie";
  if (input.points < input.aiPoints) return "behind";
  return input.rank === 1 ? "leader" : "ahead";
}
