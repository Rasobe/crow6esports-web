import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, unique } from "./support/supabase";
import { createFinishedSoloTournament } from "./support/tournaments";

requireLocalSupabase();

test("the hall of fame shows each champion and ranks the players", async ({ page }) => {
  const champion = await createPlayer(unique("Ana"));
  const runnerUp = await createPlayer(unique("Bea"));
  const tournament = await createFinishedSoloTournament([champion, runnerUp]);

  await page.goto("/es/tournaments");
  await expect(page.getByRole("link", { name: /Ver el palmarés/ })).toHaveAttribute(
    "href",
    "/es/tournaments/hall-of-fame",
  );
  await page.goto("/es/tournaments/hall-of-fame");
  await expect(page.getByRole("heading", { level: 1, name: "Palmarés" })).toBeVisible();

  const card = page.getByRole("listitem").filter({
    has: page.getByRole("heading", { name: tournament.name }),
  });
  await expect(card.getByText(champion.name, { exact: true })).toBeVisible();
  await expect(card.getByText(runnerUp.name, { exact: true })).toBeVisible();

  const row = page
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: champion.name }) });
  await expect(row.getByRole("cell").nth(1)).toHaveText("1");
  await expect(row.getByRole("link", { name: champion.name })).toHaveAttribute(
    "href",
    /^\/es\/community\/[^/]+$/,
  );
});
