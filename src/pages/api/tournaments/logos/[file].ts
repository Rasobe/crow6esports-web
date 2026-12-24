import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createTournamentLogoHandler } from "@/infrastructure/tournaments/tournament-logo-handlers";

const handleLogo = createTournamentLogoHandler(() => container.tournamentLogoStore);

export const GET: APIRoute = ({ params }) => handleLogo(params.file);
