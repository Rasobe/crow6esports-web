import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type {
  AiPredictor,
  PredictionRequest,
  PredictionSeries,
  RawAiPick,
} from "@/domain/pickem/ai-predictor";

const MODEL = "claude-opus-5-5";
const TOOL_NAME = "submit_predictions";
const MAX_TURNS = 6;
const SIDE_NAMES = {
  upper: "Upper bracket",
  lower: "Lower bracket",
  final: "Grand final",
} as const;

const SYSTEM_PROMPT = `You are the Rocket League esports analyst of Crow 6 eSports, a Spanish club. You predict RLCS brackets for a free Pick'em game where fans try to beat you.

Before predicting, search the web for recent information about the teams: results in the current RLCS season, roster changes, regional form and head-to-head records. Base every pick on that evidence and on the seeds.

Predict every series of the bracket, in the order given. Series whose teams are not known yet are fed by earlier series ("winner of S3", "loser of S5"): their teams are the ones your own earlier picks send there, so stay consistent with them.

For each series give the winner, the maps won by each side (the winner needs exactly the maps that win the best-of), your confidence from 0 to 100 and a short reason in Spanish and in English (one sentence each, under 200 characters, plain text, no dashes used as punctuation).

If the prompt lists results already played, the event is under way: only the open series are listed, their teams are known, and those results are the best evidence of current form.

When you have every pick, call ${TOOL_NAME} once with all of them.`;

const pickSchema = z.object({
  series: z.string(),
  winner: z.string(),
  winner_maps: z.number().int(),
  loser_maps: z.number().int(),
  confidence: z.number(),
  reason_es: z.string().min(1),
  reason_en: z.string().min(1),
});
const submissionSchema = z.object({ predictions: z.array(pickSchema).min(1) });

const SUBMIT_TOOL: Anthropic.Beta.BetaTool = {
  name: TOOL_NAME,
  description:
    "Submit the prediction of every series listed. Call it exactly once, with one entry per series code.",
  strict: true,
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["predictions"],
    properties: {
      predictions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "series",
            "winner",
            "winner_maps",
            "loser_maps",
            "confidence",
            "reason_es",
            "reason_en",
          ],
          properties: {
            series: { type: "string", description: "Series code, such as S12." },
            winner: { type: "string", description: "Team code of the winner, such as T3." },
            winner_maps: { type: "integer" },
            loser_maps: { type: "integer" },
            confidence: { type: "integer", description: "0 to 100." },
            reason_es: { type: "string" },
            reason_en: { type: "string" },
          },
        },
      },
    },
  },
};

/** Códigos cortos (T1, S1) en lugar de UUID: el modelo los copia sin errores. */
function codesFor(request: PredictionRequest) {
  const teamCode = new Map(
    [...request.teams]
      .sort((a, b) => a.seed - b.seed)
      .map((team, index) => [team.id, `T${index + 1}`]),
  );
  const seriesCode = new Map(request.series.map((item, index) => [item.id, `S${index + 1}`]));
  const invert = (codes: Map<string, string>) =>
    new Map([...codes].map(([id, code]) => [code, id]));
  return { teamCode, seriesCode, teamId: invert(teamCode), seriesId: invert(seriesCode) };
}

function describeSlot(
  slot: PredictionSeries["slots"]["a"],
  codes: ReturnType<typeof codesFor>,
  names: Map<string, string>,
): string {
  if ("teamId" in slot) return `${codes.teamCode.get(slot.teamId)} ${names.get(slot.teamId)}`;
  return `${slot.outcome} of ${codes.seriesCode.get(slot.seriesId)}`;
}

const stage = (side: PredictionSeries["side"], round: number) =>
  side === "final" ? SIDE_NAMES.final : `${SIDE_NAMES[side]}, round ${round}`;

export function buildPrompt(request: PredictionRequest): string {
  const codes = codesFor(request);
  const names = new Map(request.teams.map((team) => [team.id, team.name]));
  const teams = [...request.teams]
    .sort((a, b) => a.seed - b.seed)
    .map(
      (team) =>
        `${codes.teamCode.get(team.id)} | ${team.name} | ${team.region} | seed ${team.seed} | ${team.players.join(", ")}`,
    );
  const series = request.series.map(
    (item) =>
      `${codes.seriesCode.get(item.id)} | ${stage(item.side, item.round)} | Bo${item.bestOf} | ${describeSlot(item.slots.a, codes, names)} vs ${describeSlot(item.slots.b, codes, names)}`,
  );
  const format = request.format === "double_elim" ? "double elimination" : "single elimination";
  const results = (request.results ?? []).map(
    (item) =>
      `${stage(item.side, item.round)} | ${names.get(item.teamAId)} ${item.scoreA}-${item.scoreB} ${names.get(item.teamBId)}`,
  );

  return [
    `Event: ${request.eventName} (${format}).`,
    "",
    "Teams (code | name | region | seed | players):",
    ...teams,
    ...(results.length > 0 ? ["", "Results already played (stage | result):", ...results] : []),
    "",
    results.length > 0
      ? "Open series to predict (code | stage | format | A vs B):"
      : "Series in order (code | stage | format | A vs B):",
    ...series,
  ].join("\n");
}

/** Traduce los códigos de vuelta a ids. Un código que no existe invalida la respuesta. */
export function toRawPicks(input: unknown, request: PredictionRequest): RawAiPick[] {
  const codes = codesFor(request);
  const { predictions } = submissionSchema.parse(input);
  return predictions.map((pick) => {
    const seriesId = codes.seriesId.get(pick.series.trim());
    const winnerId = codes.teamId.get(pick.winner.trim());
    if (!seriesId || !winnerId) throw new Error(`Unknown code in ${pick.series}/${pick.winner}`);
    return {
      seriesId,
      winnerId,
      winnerMaps: pick.winner_maps,
      loserMaps: pick.loser_maps,
      confidence: pick.confidence,
      reasonEs: pick.reason_es,
      reasonEn: pick.reason_en,
    };
  });
}

export function createClaudeAiPredictor({ apiKey }: { apiKey: string }): AiPredictor {
  const client = new Anthropic({ apiKey });

  return {
    async predict(request) {
      const messages: Anthropic.Beta.BetaMessageParam[] = [
        { role: "user", content: buildPrompt(request) },
      ];

      for (let turn = 0; turn < MAX_TURNS; turn++) {
        const message = await client.beta.messages
          .stream({
            model: MODEL,
            max_tokens: 64000,
            betas: ["server-side-fallback-2026-07-01"],
            // Si el modelo declina la petición, la API la repite con otro modelo en la misma llamada
            fallbacks: "default",
            output_config: { effort: "high" },
            system: SYSTEM_PROMPT,
            tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 12 }, SUBMIT_TOOL],
            tool_choice: { type: "auto" },
            messages,
          })
          .finalMessage();

        if (message.stop_reason === "refusal") throw new Error("The model declined the request");

        const call = message.content.find(
          (block): block is Anthropic.Beta.BetaToolUseBlock =>
            block.type === "tool_use" && block.name === TOOL_NAME,
        );
        if (call) return toRawPicks(call.input, request);
        if (message.stop_reason === "max_tokens") throw new Error("The prediction did not fit");

        messages.push({ role: "assistant", content: message.content });
        // pause_turn: la búsqueda web sigue en curso; se reanuda con el mismo historial
        if (message.stop_reason !== "pause_turn") {
          messages.push({
            role: "user",
            content: `Send every prediction now with ${TOOL_NAME}.`,
          });
        }
      }
      throw new Error("The model never submitted the predictions");
    },
  };
}
