import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createTeamLogoHandler } from "@/infrastructure/pickem/team-logo-handlers";

const handleLogo = createTeamLogoHandler(() => container.teamLogoStore);

export const GET: APIRoute = ({ params }) => handleLogo(params.file);
