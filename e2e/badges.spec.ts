import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { awardBadges } from "../src/application/players/award-badges";
import { fakeReplay } from "../src/domain/tournaments/replay-header.fixtures";
import { createSupabaseBadgeLedger } from "../src/infrastructure/players/badge.supabase-repository";
import { createSupabaseReceivedGameRepository } from "../src/infrastructure/tournaments/received-game.supabase-repository";
import { createSupabaseTournamentDirectory } from "../src/infrastructure/tournaments/tournament.supabase-repository";
import { requireLocalSupabase } from "./support/db-test";
import { createOpenEvent, recordResult } from "./support/pickem";
import { createPlayer, localSupabase, serviceClient, signIn, unique } from "./support/supabase";
import { createFinishedSoloTournament } from "./support/tournaments";

requireLocalSupabase();

const HOUR = 60 * 60_000;

/** La tarea del tick, solo con este torneo y a esta hora. */
function runBadges(slug: string, now: Date) {
  const client = serviceClient();
  const directory = createSupabaseTournamentDirectory(client);
  return awardBadges(
    {
      tournaments: {
        listPublic: async () => (await directory.listPublic()).filter((item) => item.slug === slug),
        listEntries: directory.listEntries,
        listMatches: directory.listMatches,
      },
      games: createSupabaseReceivedGameRepository(client),
      ledger: createSupabaseBadgeLedger(client),
    },
    now,
  );
}

test("the winner earns the badges, shares them and chooses the one to show", async ({
  page,
  context,
  baseURL,
}) => {
  const ana = await createPlayer(unique("Ana"));
  const bea = await createPlayer(unique("Bea"));
  const tournament = await createFinishedSoloTournament([ana, bea]);
  await signIn(context, ana, baseURL!);
  for (const [index, [blue, orange]] of [
    [3, 1],
    [1, 2],
    [4, 0],
  ].entries()) {
    const buffer = Buffer.from(
      fakeReplay({
        guid: `badge-${index}-${ana.userId}`,
        startedAt: new Date(Date.now() + index * 9 * 60_000),
        blue: blue!,
        orange: orange!,
        players: [
          { name: ana.name, team: 0, goals: blue!, score: 500 + index },
          { name: bea.name, team: 1, goals: orange!, score: 300 + index },
        ],
      }),
    );
    const sent = await page.request.post("/api/tournaments/replays", {
      headers: { origin: baseURL! },
      multipart: {
        slug: tournament.slug,
        number: "1",
        replay: { name: "g.replay", mimeType: "application/octet-stream", buffer },
      },
    });
    expect(await sent.json()).toMatchObject({ saved: 1, review: 0 });
  }

  // Recién acabado, las de una sola persona esperan a las últimas repeticiones
  await runBadges(tournament.slug, new Date());
  const profile = `/es/community/${await publicId(ana.userId)}`;
  await page.goto(profile);
  const badges = page.locator(".badge-case");
  await expect(badges.getByRole("button", { name: "Caja negra" })).toBeVisible();
  await expect(badges.getByRole("button", { name: "MVP" })).toHaveCount(0);

  await runBadges(tournament.slug, new Date(Date.now() + 25 * HOUR));
  await runBadges(tournament.slug, new Date(Date.now() + 26 * HOUR));
  await page.reload();
  await expect(page.locator(".player-hero__pin")).toHaveAttribute("alt", "MVP");
  await expect(badges.getByRole("button", { name: "Máximo goleador" })).toBeVisible();
  await expect(badges.getByRole("button", { name: "Hat-trick" })).toBeVisible();
  await badges.getByRole("button", { name: "MVP" }).click();
  const dialog = page.getByRole("dialog", { name: "MVP" });
  await expect(dialog).toContainText("501 puntos de media por partida.");
  await expect(dialog.getByRole("link", { name: tournament.name })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include("dialog[open]").analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
  await dialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(dialog).toBeHidden();

  // El enlace compartido llega con la insignia abierta
  await page.goto("/es/community/badges");
  await page.goto(`${profile}#top_scorer`);
  await expect(page.getByRole("dialog", { name: "Máximo goleador" })).toContainText("8 goles");

  await page.goto("/es/account");
  const picker = page.locator(".badge-picker");
  await expect(picker.getByRole("button", { name: "MVP" })).toHaveAttribute("aria-pressed", "true");
  await picker.getByRole("button", { name: "Cascarón" }).click();
  await expect(page.locator(".toast", { hasText: "Perfil guardado." })).toBeVisible();
  await expect(picker.getByRole("button", { name: "Cascarón" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.goto("/es/community");
  await page.getByRole("searchbox").fill(ana.name);
  await expect(page.getByRole("img", { name: "Cascarón" }).first()).toBeVisible();

  await page.goto("/es/account");
  await picker.getByRole("button", { name: "Ninguna" }).click();
  await expect(picker.getByRole("button", { name: "Ninguna" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.goto(profile);
  await expect(page.locator(".player-hero__pin")).toHaveCount(0);
});

test("winning a finished set of predictions earns its two badges", async () => {
  const { event, firstRound } = await createOpenEvent();
  const series = firstRound[0]!;
  const player = await createPlayer(unique("Oráculo"));
  const client = serviceClient();
  const joined = { user_id: player.userId, accepted_terms_at: new Date().toISOString() };
  expect((await client.from("pickem_profiles").insert(joined)).error).toBeNull();
  const pick = (winnerId: string, scoreA: number, scoreB: number) => ({
    series_id: series.id,
    winner_id: winnerId,
    score_a: scoreA,
    score_b: scoreB,
  });
  const mine = { user_id: player.userId, ...pick(series.teamAId!, 3, 1) };
  expect((await client.from("pickem_predictions").insert(mine)).error).toBeNull();
  const reasons = { confidence: 60, reason_es: "Prueba", reason_en: "Test" };
  const ai = { ...pick(series.teamBId!, 1, 3), ...reasons };
  expect((await client.from("pickem_ai_predictions").insert(ai)).error).toBeNull();
  await recordResult(series, 3, 1);

  const badges = async () => {
    expect((await client.rpc("award_account_badges")).error).toBeNull();
    const { data } = await client
      .from("player_badges")
      .select("badge")
      .eq("user_id", player.userId)
      .eq("event_id", event.id)
      .order("badge");
    return data?.map(({ badge }) => badge);
  };
  expect(await badges()).toEqual([]);
  await client.from("pickem_events").update({ status: "finished" }).eq("id", event.id);
  expect(await badges()).toEqual(["bot_breaker", "oracle"]);
  expect(await badges()).toEqual(["bot_breaker", "oracle"]);
});

test("badges cannot be given with the public key", async () => {
  const eva = await createPlayer(unique("Eva"));
  const { url, anonKey } = localSupabase();
  const anon = createClient(url, anonKey);
  const own = { user_id: eva.userId, badge: "mvp" };
  expect((await anon.from("player_badges").insert(own)).error).not.toBeNull();
  expect((await anon.rpc("award_account_badges")).error).not.toBeNull();
});

test("the badges page explains each one and has no accessibility violations", async ({ page }) => {
  await page.goto("/es/community/badges");
  await expect(page.locator(".badge-card")).toHaveCount(9);
  await page.waitForTimeout(1500);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("astro-dev-toolbar")
    .analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
});

async function publicId(userId: string): Promise<string> {
  const { data } = await serviceClient()
    .from("profiles")
    .select("public_id")
    .eq("user_id", userId)
    .single();
  return data!.public_id as string;
}
