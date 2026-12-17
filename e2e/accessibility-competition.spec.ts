import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, unique } from "./support/supabase";
import {
  createFinishedSoloTournament,
  createLiveSoloTournament,
  createSoloTournament,
} from "./support/tournaments";

requireLocalSupabase();

/** Igual que en quality.spec: sin WCAG A/AA rotos, medido con las entradas ya terminadas. */
async function expectNoViolations(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished),
    ),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("astro-dev-toolbar")
    .analyze();
  expect(
    violations.map(({ id, nodes }) => `${id} (${nodes.length})`),
    path,
  ).toEqual([]);
}

for (const route of [
  "/tournaments",
  "/predictions",
  "/predictions/free",
  "/predictions/play",
  "/predictions/ranking",
  "/community",
  "/matches",
]) {
  test(`has no accessibility violations on /es${route}`, async ({ page }) => {
    await expectNoViolations(page, `/es${route}`);
  });
}

test("tournament pages have no accessibility violations in any state", async ({ page }) => {
  const players = await Promise.all(
    ["Ana", "Bea", "Cris", "Dani"].map((n) => createPlayer(unique(n))),
  );
  const open = await createSoloTournament("registration");
  const { tournament: live } = await createLiveSoloTournament([players[0], players[1]]);
  const finished = await createFinishedSoloTournament([players[2], players[3]]);

  for (const path of [
    `/es/tournaments/${open.slug}`,
    `/es/tournaments/${live.slug}`,
    `/es/tournaments/${live.slug}/m/1`,
    `/es/tournaments/${finished.slug}`,
  ]) {
    await expectNoViolations(page, path);
  }
});
