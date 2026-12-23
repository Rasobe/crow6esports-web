import { expect, test } from "@playwright/test";
import { recordMatchResult } from "@/application/tournaments/tournament-admin";
import { createSupabaseBroadcastRepository } from "@/infrastructure/tournaments/broadcast.supabase-repository";
import { signInStaff } from "./support/admin-login";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, createTournamentStaff, serviceClient, unique } from "./support/supabase";
import { createLiveSoloTournament, tournamentRepository } from "./support/tournaments";

requireLocalSupabase();

test("the desk gives a caster link that opens without an account", async ({ page, browser }) => {
  const { tournament } = await createLiveSoloTournament([
    await createPlayer(unique("Ana")),
    await createPlayer(unique("Bea")),
  ]);
  await signInStaff(page, await createTournamentStaff());
  await page.goto(`/admin/tournaments/${tournament.slug}/live`);
  const desk = page.getByRole("region", { name: "Hoja para casters" });
  const url = await desk.getByRole("button", { name: "Copiar enlace" }).getAttribute("title");

  const visitor = await (await browser.newContext()).newPage();
  const response = await visitor.goto(url!);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["x-robots-tag"]).toContain("noindex");
  await expect(visitor.locator(".caster-team")).toHaveCount(2);
  await expect(visitor.getByText("Es la primera vez que se cruzan.")).toBeVisible();
  await expect(visitor.getByText("La IA aún no ha dado su predicción.")).toBeVisible();
});

test("the sheet follows the live score while the caster reads another series", async ({ page }) => {
  const players = await Promise.all(
    ["Ana", "Bea", "Carla", "Dani"].map((name) => createPlayer(unique(name))),
  );
  const { tournament, matches } = await createLiveSoloTournament(players);
  const [first, second] = matches.filter((match) => match.teamAId && match.teamBId);
  const broadcasts = createSupabaseBroadcastRepository(serviceClient());
  await page.goto(`/es/tournaments/${tournament.slug}/casters`);
  const bar = page.locator(".caster-live");
  await expect(bar).toContainText("Sin serie en antena");

  await broadcasts.saveState(tournament.id, {
    matchId: first!.id,
    isSwapped: false,
    isHidden: false,
  });
  const goals = bar.locator(".caster-live__goals");
  await expect(goals).toHaveText(["0", "0"], { timeout: 15_000 });

  await page.locator(`.caster-series a[href$="${second!.id}"]`).click();
  await expect(page.locator(".caster-versus")).toContainText("Partido 2");
  const teams = await page.locator(".caster-team__name").allTextContents();

  await broadcasts.replaceLiveGames(tournament.id, first!.id, [], ["a"]);
  await expect(goals).toHaveText(["1", "0"], { timeout: 15_000 });
  await expect(page.locator(".caster-team__name")).toHaveText(teams);
  await expect(page.locator(".caster-players li")).toHaveCount(2);

  await bar.getByRole("link", { name: "Volver al directo" }).click();
  await expect(page.locator(".caster-versus")).toHaveCount(0);
  await expect(page.locator(".caster-team__name")).not.toHaveText(teams);
});

test("the series list never covers the bracket, and a finished series is not live", async ({
  page,
}) => {
  const players = await Promise.all(
    ["Ana", "Bea", "Carla", "Dani"].map((name) => createPlayer(unique(name))),
  );
  const { tournament, matches } = await createLiveSoloTournament(players);
  const [first] = matches.filter((match) => match.teamAId && match.teamBId);
  const result = await recordMatchResult(tournamentRepository(), tournament, first!.id, {
    scoreA: 2,
    scoreB: 1,
  });
  expect(result.ok).toBe(true);
  await createSupabaseBroadcastRepository(serviceClient()).saveState(tournament.id, {
    matchId: first!.id,
    isSwapped: false,
    isHidden: false,
  });

  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto(`/es/tournaments/${tournament.slug}/casters`);
  const finished = page.locator('.caster-series [data-queue="finished"]');
  await expect(finished.locator("a")).toHaveCount(1);
  await expect(finished).not.toContainText("En directo");

  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  const list = (await page.locator(".caster__series").boundingBox())!;
  const bracket = (await page.locator(".caster__bracket").boundingBox())!;
  expect(list.y + list.height).toBeLessThanOrEqual(bracket.y);
});
