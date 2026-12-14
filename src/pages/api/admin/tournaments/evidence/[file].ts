import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createEvidenceHandler } from "@/infrastructure/tournaments/evidence-handler";

const handleEvidence = createEvidenceHandler(() => container.evidenceFiles);

export const GET: APIRoute = ({ params }) => handleEvidence(params.file);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
