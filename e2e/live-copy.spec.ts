import { expect, test, type Page } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, serviceClient, signIn, unique } from "./support/supabase";
import { createLiveSoloTournament } from "./support/tournaments";

requireLocalSupabase();

const liveQuery = (page: Page) =>
  page.locator("tournament-page").first().getAttribute("data-live-query");

test("who watches shares a copy of the page, and who plays keeps their own", async ({
  page,
  browser,
  baseURL,
}) => {
  const [ana, bea, watcher] = await Promise.all(
    ["Ana", "Bea", "Leo"].map((name) => createPlayer(unique(name))),
  );
  const { tournament, matches } = await createLiveSoloTournament([ana!, bea!]);
  const tournamentUrl = `/es/tournaments/${tournament.slug}`;
  const matchUrl = `${tournamentUrl}/m/1`;

  await page.goto(matchUrl);
  expect(await liveQuery(page)).toBe("?live=guest");

  await signIn(page.context(), watcher!, baseURL!);
  await page.goto(matchUrl);
  expect(await liveQuery(page)).toBe("?live=signed");

  const playing = await browser.newContext({ baseURL });
  await signIn(playing, ana!, baseURL!);
  const own = await playing.newPage();
  await own.goto(matchUrl);
  await expect(own.locator("match-chat")).toBeVisible();
  expect(await liveQuery(own)).toBeNull();

  // Ni con su sesión lleva la copia compartida nada suyo
  const shared = await playing.request.get(`${matchUrl}?live=guest`);
  expect(shared.headers()["cache-control"]).toBe("public, max-age=0, must-revalidate");
  expect(await shared.text()).not.toContain("<match-chat");
  const personal = await playing.request.get(matchUrl);
  expect(personal.headers()["cache-control"]).toBe("private, no-store");

  // En el torneo, su copia resalta sus partidos sin leer la sesión
  await own.goto(tournamentUrl);
  await expect(own.locator(".match-card--mine")).toHaveCount(1);
  const query = await liveQuery(own);
  expect(query).toContain("entry=");
  expect(await (await page.request.get(tournamentUrl + query)).text()).toContain(
    "match-card--mine",
  );
  await playing.close();

  // Un resultado nuevo le llega a quien mira sin recargar
  await page.clock.install();
  await page.goto(matchUrl);
  const { error } = await serviceClient()
    .from("tournament_live_games")
    .insert({ match_id: matches[0]!.id, tournament_id: tournament.id, winners: ["a"] });
  expect(error).toBeNull();
  await page.clock.fastForward(31_000);
  await expect(page.locator(".match-page__status")).toHaveText("En juego");
});
