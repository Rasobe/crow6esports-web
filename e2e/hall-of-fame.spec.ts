import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, unique } from "./support/supabase";
import {
  createFinishedSoloTournament,
  createFinishedTeamTournament,
  createTeam,
} from "./support/tournaments";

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

  // Quién va primero depende de todos los torneos acabados de la base: el orden lo prueban
  // los tests unitarios de rankPlayers. Aquí, que el ranking sale y enlaza a los perfiles
  const ranking = page.getByRole("region", { name: "Ranking de jugadores" });
  await expect(ranking.getByRole("row").nth(1).getByRole("link")).toHaveAttribute(
    "href",
    /^\/es\/community\/[^/]+$/,
  );
});

test("the team showcase shows the teams with the most titles", async ({ page }) => {
  const suffix = randomUUID().slice(0, 4).toUpperCase();
  const [crowsCaptain, wolvesCaptain] = await Promise.all([
    createPlayer(unique("Capitana")),
    createPlayer(unique("Capitán")),
  ]);
  const crows = {
    team: await createTeam(crowsCaptain, `Crows ${suffix}`, `C${suffix}`),
    captain: crowsCaptain,
  };
  const wolves = {
    team: await createTeam(wolvesCaptain, `Wolves ${suffix}`, `W${suffix}`),
    captain: wolvesCaptain,
  };
  await createFinishedTeamTournament([crows, wolves]);
  await createFinishedTeamTournament([crows, wolves]);

  await page.goto("/es/tournaments/hall-of-fame");
  // Puede haber equipos con más títulos de otros tests: el orden lo prueban los de rankTeams.
  // Aquí, que la vitrina sale con equipos de verdad, enlazados a su página
  const showcase = page.getByRole("region", { name: "Vitrina de equipos" });
  const cards = showcase.getByRole("listitem");
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeLessThanOrEqual(3);
  await expect(cards.first().getByRole("link")).toHaveAttribute(
    "href",
    /^\/es\/community\/teams\/[0-9a-f-]{36}$/,
  );
  // Crows suma dos títulos, así que el primero de la vitrina tiene al menos esos
  const leaderTitles = Number(await cards.first().getByRole("definition").first().textContent());
  expect(leaderTitles).toBeGreaterThanOrEqual(2);

  // Los dos títulos salen también en la vitrina de trofeos del equipo
  await page.goto(`/es/community/teams/${crows.team.id}`);
  const trophies = page.getByRole("region", { name: "Vitrina de trofeos" }).getByRole("listitem");
  await expect(trophies).toHaveCount(2);
  await expect(trophies.filter({ hasText: "Campeón" })).toHaveCount(2);
});
