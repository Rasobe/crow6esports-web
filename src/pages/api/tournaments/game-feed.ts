import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createGameFeedHandler } from "@/infrastructure/tournaments/game-feed-handler";

const handle = createGameFeedHandler(() => container.receivedGames);

export const ALL: APIRoute = ({ request }) => handle(request);
