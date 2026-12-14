import type Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-opus-5-5";
const MAX_TURNS = 6;

export interface ToolRun<T> {
  effort: "medium" | "high";
  /** Búsquedas web que puede hacer; 0 para no darle esa herramienta. */
  webSearches: number;
  system: string;
  prompt: string;
  tool: Anthropic.Beta.BetaTool;
  /** Valida la entrada de la herramienta; lanza si no encaja. */
  parse: (input: unknown) => T;
}

/** Conversa con el modelo hasta que llama a la herramienta de envío. */
export async function runUntilSubmitted<T>(client: Anthropic, run: ToolRun<T>): Promise<T> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: run.prompt }];

  const search: Anthropic.Beta.BetaWebSearchTool20260209[] =
    run.webSearches > 0
      ? [{ type: "web_search_20260209", name: "web_search", max_uses: run.webSearches }]
      : [];

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const message = await client.beta.messages
      .stream({
        model: MODEL,
        max_tokens: 64000,
        betas: ["server-side-fallback-2026-07-01"],
        // Si el modelo declina la petición, la API la repite con otro modelo en la misma llamada
        fallbacks: "default",
        output_config: { effort: run.effort },
        system: run.system,
        tools: [...search, run.tool],
        tool_choice: { type: "auto" },
        messages,
      })
      .finalMessage();

    if (message.stop_reason === "refusal") throw new Error("The model declined the request");
    // Una entrada cortada por max_tokens puede parecer completa: no se usa
    if (message.stop_reason === "max_tokens") throw new Error("The prediction did not fit");

    const call = message.content.find(
      (block): block is Anthropic.Beta.BetaToolUseBlock =>
        block.type === "tool_use" && block.name === run.tool.name,
    );
    if (call) return run.parse(call.input);

    messages.push({ role: "assistant", content: message.content });
    // pause_turn: la búsqueda web sigue en curso; se reanuda con el mismo historial
    if (message.stop_reason !== "pause_turn") {
      messages.push({ role: "user", content: `Send every prediction now with ${run.tool.name}.` });
    }
  }
  throw new Error("The model never submitted the predictions");
}
