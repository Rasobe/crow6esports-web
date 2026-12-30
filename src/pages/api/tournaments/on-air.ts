import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createOnAirHandler } from "@/infrastructure/tournaments/on-air-handler";
import { onAirSeries } from "@/ui/features/tournaments/lib/on-air-series";
import { createTranslator, DEFAULT_LOCALE } from "@/ui/i18n";

const t = createTranslator(DEFAULT_LOCALE, "tournaments");

const handle = createOnAirHandler(
  () => ({
    games: container.receivedGames,
    directory: container.tournamentDirectory,
    broadcasts: container.broadcasts,
  }),
  ({ page, broadcast }) => onAirSeries(page, broadcast, t),
);

export const ALL: APIRoute = ({ request }) => handle(request);
