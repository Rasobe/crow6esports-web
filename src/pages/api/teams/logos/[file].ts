import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createTeamLogoHandler } from "@/infrastructure/teams/team-handlers";

const handleLogo = createTeamLogoHandler(() => container.teamLogoFiles);

export const GET: APIRoute = ({ params }) => handleLogo(params.file);
