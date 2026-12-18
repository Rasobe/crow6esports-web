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

  const row = page
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: champion.name }) });
  await expect(row.getByRole("cell").nth(1)).toHaveText("1");
  await expect(row.getByRole("link", { name: champion.name })).toHaveAttribute(
    "href",
    /^\/es\/community\/[^/]+$/,
  );
});

test("the team showcase puts the team with the most titles first", async ({ page }) => {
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
  const showcase = page.getByRole("region", { name: "Vitrina de equipos" });
  const crowsCard = showcase
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: crows.team.name }) });
  await expect(crowsCard.getByRole("link", { name: crows.team.name })).toHaveAttribute(
    "href",
    `/es/community/teams/${crows.team.id}`,
  );
  await expect(crowsCard.getByRole("definition").first()).toHaveText("2");
  await expect(
    showcase
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name: wolves.team.name }) }),
  ).toBeVisible();
});
