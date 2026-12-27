import { expect, test } from "@playwright/test";
import { recordMatchResult } from "@/application/tournaments/tournament-admin";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, unique } from "./support/supabase";
import { createLiveSoloTournament, tournamentRepository } from "./support/tournaments";

requireLocalSupabase();

test("the OBS bracket follows the results, also while its scene is not on air", async ({
  page,
}) => {
  const players = [await createPlayer(unique("Ana")), await createPlayer(unique("Bea"))];
  const { tournament, matches } = await createLiveSoloTournament(players);
  const final = matches.find((match) => match.teamAId && match.teamBId)!;
  // OBS marca como oculta la página de una fuente que no está en pantalla
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { get: () => true });
  });
  await page.goto(`/es/tournaments/${tournament.slug}/overlay`);
  const scores = page.locator(".match-card__score");
  await expect(page.locator(".match-card")).toHaveCount(1);
  await expect(scores).toHaveText(["", ""]);

  const recorded = await recordMatchResult(tournamentRepository(), tournament, final.id, {
    scoreA: 2,
    scoreB: 1,
  });
  expect(recorded.ok).toBe(true);
  await expect(scores).toHaveText(["2", "1"]);
});
