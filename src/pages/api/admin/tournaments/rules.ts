import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createRuleTemplatesHandler } from "@/infrastructure/tournaments/rule-templates-handler";

const handleTemplates = createRuleTemplatesHandler(() => container.rulesTemplates);

export const POST: APIRoute = ({ request }) => handleTemplates(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
