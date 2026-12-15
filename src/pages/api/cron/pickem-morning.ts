import { siteConfig } from "@config/site";
import type { APIRoute } from "astro";
import { runMorningAutomation } from "@/application/pickem/automation";
import { container } from "@/infrastructure/container";
import { createCronHandler } from "@/infrastructure/http/cron-handler";

const handle = createCronHandler(
  () => container.cronSecret,
  () =>
    runMorningAutomation({
      repository: container.pickemRepository,
      log: container.automationLog,
      announcer: container.pickemAnnouncer,
      predictor: container.aiPredictor,
      playUrl: `${siteConfig.url}/es/predictions/play`,
    }),
);

export const GET: APIRoute = ({ request }) => handle(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
