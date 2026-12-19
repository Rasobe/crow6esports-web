import { expect, test } from "@playwright/test";
import { signInStaff } from "./support/admin-login";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, createTournamentStaff, unique } from "./support/supabase";
import { createLiveSoloTournament } from "./support/tournaments";

requireLocalSupabase();

test("the desk opens the caster sheet of the selected series", async ({ page }) => {
  const ana = await createPlayer(unique("Ana"));
  const bea = await createPlayer(unique("Bea"));
  const { tournament } = await createLiveSoloTournament([ana, bea]);
  await signInStaff(page, await createTournamentStaff());

  await page.goto(`/admin/tournaments/${tournament.slug}/live`);
  const link = page.getByRole("link", { name: "Hoja para casters" });
  await page.goto((await link.getAttribute("href"))!);

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hoja para casters");
  const teams = page.locator(".casters__team");
  await expect(teams).toHaveCount(2);
  await expect(teams.first().getByRole("heading", { name: "Plantilla" })).toBeVisible();
  await expect(page.getByText("Es la primera vez que se cruzan en este torneo.")).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.screenshot({
    path: "/private/tmp/claude-501/s/327516786270/scratchpad/scenes/caster-sheet.png",
    fullPage: true,
  });
});
