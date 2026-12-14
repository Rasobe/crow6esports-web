import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { PredictionSeries } from "@/domain/brackets/bracket-path";
import type {
  BracketPredictionRequest,
  BracketPredictor,
} from "@/domain/tournaments/bracket-prediction";
import { runUntilSubmitted } from "@/infrastructure/ai/claude-tool-run";

const TOOL_NAME = "submit_bracket";

const SYSTEM_PROMPT = `You predict the bracket of an amateur Rocket League tournament organised by Crow 6 eSports, a Spanish club. The prediction is published once and never changes, so players can see how many matches you got right.

You only know each team's seed and the ranks its starters declare (from bronze_1 to supersonic_legend), plus the Swiss stage results when there was one. Ranks are self-declared and may be missing. Judge each match on that evidence. Results already played count more than ranks. Pick an upset only where two teams are close.

Predict every match in the order given. Matches whose teams are not known yet are fed by earlier ones ("winner of M3", "loser of M5"): their teams are the ones your own earlier picks send there. The winner of the final is your champion.

When you have every pick, call ${TOOL_NAME} once with all of them.`;

const SUBMIT_TOOL: Anthropic.Beta.BetaTool = {
  name: TOOL_NAME,
  description:
    "Submit the predicted winner of every match listed. Call it exactly once, with one entry per match code.",
  strict: true,
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["picks"],
    properties: {
      picks: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["match", "winner"],
          properties: {
            match: { type: "string", description: "Match code, such as M12." },
            winner: { type: "string", description: "Team code of the winner, such as T3." },
          },
        },
      },
    },
  },
};

const submissionSchema = z.object({
  picks: z.array(z.object({ match: z.string(), winner: z.string() })).min(1),
});

/** Códigos cortos en lugar de UUID, y sin nombres: a la IA no le sale ningún dato personal. */
const codesOf = (prefix: string, items: readonly { id: string }[]) =>
  new Map(items.map((item, index) => [item.id, `${prefix}${index + 1}`]));

const SIDE_NAMES: Record<PredictionSeries["side"], string> = {
  upper: "upper bracket",
  lower: "lower bracket",
  final: "final",
  swiss: "Swiss stage",
};

export function buildBracketPrompt(request: BracketPredictionRequest): string {
  const team = codesOf("T", request.teams);
  const match = codesOf("M", request.series);
  const describe = (slot: PredictionSeries["slots"]["a"]) =>
    "teamId" in slot ? team.get(slot.teamId) : `${slot.outcome} of ${match.get(slot.seriesId)}`;
  const format = request.format === "double_elim" ? "double elimination" : "single elimination";

  return [
    `${request.mode} tournament, ${format}, ${request.teams.length} teams.`,
    "",
    "Teams (code | seed | declared ranks of the starters):",
    ...request.teams.map(
      ({ id, seed, ranks }) =>
        `${team.get(id)} | seed ${seed} | ${ranks.length > 0 ? ranks.join(", ") : "not declared"}`,
    ),
    ...(request.results.length > 0
      ? [
          "",
          "Swiss stage results between these teams:",
          ...request.results.map(
            (item) =>
              `round ${item.round} | ${team.get(item.teamAId)} ${item.scoreA}-${item.scoreB} ${team.get(item.teamBId)}`,
          ),
        ]
      : []),
    "",
    "Matches in order (code | stage | format | A vs B):",
    ...request.series.map(
      ({ id, side, round, bestOf, slots }) =>
        `${match.get(id)} | ${SIDE_NAMES[side]}${side === "final" ? "" : `, round ${round}`} | Bo${bestOf} | ${describe(slots.a)} vs ${describe(slots.b)}`,
    ),
  ].join("\n");
}

/** Traduce los códigos de vuelta a ids. Un código que no existe invalida la respuesta. */
export function toBracketPicks(
  input: unknown,
  request: BracketPredictionRequest,
): Map<string, string> {
  const invert = (codes: Map<string, string>) =>
    new Map([...codes].map(([id, code]) => [code, id]));
  const teamId = invert(codesOf("T", request.teams));
  const matchId = invert(codesOf("M", request.series));
  return new Map(
    submissionSchema.parse(input).picks.map((pick): [string, string] => {
      const match = matchId.get(pick.match.trim());
      const winner = teamId.get(pick.winner.trim());
      if (!match || !winner) throw new Error(`Unknown code in ${pick.match}/${pick.winner}`);
      return [match, winner];
    }),
  );
}

export function createClaudeBracketPredictor({ apiKey }: { apiKey: string }): BracketPredictor {
  const client = new Anthropic({ apiKey });
  return {
    predict: (request) =>
      runUntilSubmitted(client, {
        effort: "medium",
        // Son equipos aficionados: en la web no hay nada que buscar
        webSearches: 0,
        system: SYSTEM_PROMPT,
        prompt: buildBracketPrompt(request),
        tool: SUBMIT_TOOL,
        parse: (input) => toBracketPicks(input, request),
      }),
  };
}
