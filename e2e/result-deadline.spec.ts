import { expect, test } from "@playwright/test";
import { createSupabaseNotificationOutbox } from "@/infrastructure/players/notification.supabase";
import { createPlayerNoticeSender } from "@/infrastructure/tournaments/notify-players";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, serviceClient, signIn, unique } from "./support/supabase";
import { createLiveSoloTournament, tournamentRepository } from "./support/tournaments";

requireLocalSupabase();

test("the rival is warned twice without reloading, and after 5 minutes the result stands", async ({
  page,
  context,
  baseURL,
}) => {
  const client = serviceClient();
  const ana = await createPlayer(unique("Ana"));
  const bea = await createPlayer(unique("Bea"));
  const { tournament } = await createLiveSoloTournament([ana, bea]);
  const [match] = await tournamentRepository().listMatches(tournament.id);
  const entries = await tournamentRepository().listEntries(tournament);
  const anaIsA = entries.find(({ id }) => id === match!.teamAId)!.name === ana.name;
  const notify = createPlayerNoticeSender({
    getRepository: tournamentRepository,
    getOutbox: () => createSupabaseNotificationOutbox(client),
  });
  /** Lo que hace la tarea de cada minuto, con el resultado puesto hace ese rato. */
  const reportedAgo = async (minutes: number) => {
    const { error } = await client
      .from("tournament_reports")
      .update({ reported_at: new Date(Date.now() - minutes * 60_000).toISOString() })
      .eq("match_id", match!.id);
    expect(error).toBeNull();
    await notify(tournament);
  };

  await signIn(context, bea, baseURL!);
  await page.clock.install();
  // En la página del torneo, no en la del partido
  await page.goto(`/es/tournaments/${tournament.slug}`);
  await expect(page.getByRole("button", { name: /^Avisos/ })).toBeVisible();
  const toast = page.locator(".toast--notice");
  const game = anaIsA ? { a: 2, b: 0 } : { a: 0, b: 2 };
  const isSaved = await tournamentRepository().saveReport(
    match!.id,
    anaIsA ? "a" : "b",
    [game, game],
    null,
  );
  expect(isSaved).toBe(true);
  await notify(tournament);
  await page.clock.runFor(30_000);
  await expect(toast.filter({ hasText: `${ana.name} (` })).toContainText(
    /antes de las \d{2}:\d{2} \(hora de España\)/,
  );

  await reportedAgo(3.5);
  await page.clock.runFor(30_000);
  await expect(toast.filter({ hasText: "Último aviso" })).toContainText(ana.name);
  // Sustituye al primero, y lleva al partido
  await expect(toast).toHaveCount(1);
  await expect(toast.getByRole("link")).toHaveAttribute("href", /\/m\/1$/);
  await page.getByRole("button", { name: /^Avisos/ }).click();
  await expect(page.locator(".notification-bell__item").first()).toContainText("Último aviso");

  await reportedAgo(5);
  await page.goto(`/es/tournaments/${tournament.slug}/m/1`);
  await expect(page.locator(".match-page__status")).toHaveText("Terminado");
});
