import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { SeriesSide } from "@/domain/brackets/series";
import type {
  ForecastRequest,
  RawForecast,
  SeriesForecaster,
} from "@/domain/tournaments/series-forecast";
import { runUntilSubmitted } from "@/infrastructure/ai/claude-tool-run";

const TOOL_NAME = "submit_forecasts";

const SYSTEM_PROMPT = `You are the analyst of Crow 6 eSports, a Spanish club, previewing the next series of an amateur Rocket League tournament it organises. The casters read your preview on air and the audience sees it on the series page, then everyone checks whether you got it right.

You only know each team's seed, the ranks its starters declare (from bronze_1 to supersonic_legend) and the results already played in this tournament. Ranks are self-declared and may be missing. Results in this tournament count more than ranks: who each team has beaten, by how much, and any head-to-head between the two teams.

For each series give the winner, the maps won by each side (the winner needs exactly the maps that win the best-of), the winner's chance from 50 to 99 and a short reason in Spanish and in English (one sentence each, under 160 characters, plain text, no dashes used as punctuation). Write the reason for an audience: name the evidence, refer to teams as "the favourite", "the underdog" or by seed, never by code. Close teams deserve a chance near 50.

When you have every series, call ${TOOL_NAME} once with all of them.`;

const forecastSchema = z.object({
  series: z.string(),
  winner: z.string(),
  winner_maps: z.number().int(),
  loser_maps: z.number().int(),
  chance: z.number(),
  reason_es: z.string().min(1),
  reason_en: z.string().min(1),
});
const submissionSchema = z.object({ forecasts: z.array(forecastSchema).min(1) });

const SUBMIT_TOOL: Anthropic.Beta.BetaTool = {
  name: TOOL_NAME,
  description:
    "Submit the forecast of every series listed. Call it exactly once, with one entry per series code.",
  strict: true,
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["forecasts"],
    properties: {
      forecasts: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "series",
            "winner",
            "winner_maps",
            "loser_maps",
            "chance",
            "reason_es",
            "reason_en",
          ],
          properties: {
            series: { type: "string", description: "Series code, such as S2." },
            winner: { type: "string", description: "Team code of the winner, such as T3." },
            winner_maps: { type: "integer" },
            loser_maps: { type: "integer" },
            chance: { type: "integer", description: "The winner's chance, 50 to 99." },
            reason_es: { type: "string" },
            reason_en: { type: "string" },
          },
        },
      },
    },
  },
};

const SIDE_NAMES: Record<SeriesSide, string> = {
  upper: "upper bracket",
  lower: "lower bracket",
  final: "final",
  swiss: "Swiss stage",
};

const stage = (side: SeriesSide, round: number) =>
  side === "final" ? SIDE_NAMES.final : `${SIDE_NAMES[side]}, round ${round}`;

/** Códigos cortos en lugar de UUID, y sin nombres: a la IA no le sale ningún dato personal. */
function codesFor(request: ForecastRequest) {
  const teamCode = new Map(
    [...request.teams]
      .sort((a, b) => (a.seed ?? Infinity) - (b.seed ?? Infinity))
      .map((team, index) => [team.id, `T${index + 1}`]),
  );
  const seriesCode = new Map(request.series.map((item, index) => [item.id, `S${index + 1}`]));
  const invert = (codes: Map<string, string>) =>
    new Map([...codes].map(([id, code]) => [code, id]));
  return { teamCode, seriesCode, teamId: invert(teamCode), seriesId: invert(seriesCode) };
}

export function buildForecastPrompt(request: ForecastRequest): string {
  const { teamCode, seriesCode } = codesFor(request);
  const code = (id: string) => teamCode.get(id) ?? "unknown team";
  const teams = [...request.teams]
    .sort((a, b) => (a.seed ?? Infinity) - (b.seed ?? Infinity))
    .map(
      ({ id, seed, ranks }) =>
        `${code(id)} | ${seed === null ? "no seed" : `seed ${seed}`} | ${ranks.length > 0 ? ranks.join(", ") : "not declared"}`,
    );
  const results = request.results.map(
    ({ side, round, teamAId, teamBId, scoreA, scoreB, winnerId }) =>
      scoreA === null || scoreB === null
        ? `${stage(side, round)} | ${code(winnerId)} won by forfeit against ${code(winnerId === teamAId ? teamBId : teamAId)}`
        : `${stage(side, round)} | ${code(teamAId)} ${scoreA}-${scoreB} ${code(teamBId)}`,
  );
  const series = request.series.map(
    ({ id, side, round, bestOf, teamAId, teamBId }) =>
      `${seriesCode.get(id)} | ${stage(side, round)} | Bo${bestOf} | ${code(teamAId)} vs ${code(teamBId)}`,
  );

  return [
    `${request.mode} tournament, ${request.teams.length} teams.`,
    "",
    "Teams (code | seed | declared ranks of the starters):",
    ...teams,
    "",
    ...(results.length > 0
      ? ["Results already played (stage | result):", ...results]
      : ["No series has been played yet."]),
    "",
    "Series to forecast (code | stage | format | A vs B):",
    ...series,
  ].join("\n");
}

/** Traduce los códigos de vuelta a ids. Un código que no existe invalida la respuesta. */
export function toRawForecasts(input: unknown, request: ForecastRequest): RawForecast[] {
  const { teamId, seriesId } = codesFor(request);
  return submissionSchema.parse(input).forecasts.map((item) => {
    const matchId = seriesId.get(item.series.trim());
    const winnerId = teamId.get(item.winner.trim());
    if (!matchId || !winnerId) throw new Error(`Unknown code in ${item.series}/${item.winner}`);
    return {
      matchId,
      winnerId,
      winnerMaps: item.winner_maps,
      loserMaps: item.loser_maps,
      chance: item.chance,
      reasonEs: item.reason_es,
      reasonEn: item.reason_en,
    };
  });
}

export function createClaudeSeriesForecaster({ apiKey }: { apiKey: string }): SeriesForecaster {
  const client = new Anthropic({ apiKey });
  return {
    forecast: (request) =>
      runUntilSubmitted(client, {
        effort: "medium",
        // Son equipos aficionados: en la web no hay nada que buscar
        webSearches: 0,
        system: SYSTEM_PROMPT,
        prompt: buildForecastPrompt(request),
        tool: SUBMIT_TOOL,
        parse: (input) => toRawForecasts(input, request),
      }),
  };
}
