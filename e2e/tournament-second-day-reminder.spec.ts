import { expect, test } from "@playwright/test";
import { recordMatchResult } from "@/application/tournaments/tournament-admin";
import { sendTournamentReminders } from "@/application/tournaments/tournament-reminders";
import { secondDayReminders } from "@/domain/tournaments/second-day";
import type { ReminderEmail } from "@/domain/tournaments/tournament-reminder";
import { createSupabaseNotificationOutbox } from "@/infrastructure/players/notification.supabase";
import { createPlayerNoticeSender } from "@/infrastructure/tournaments/notify-players";
import { createSupabaseReminderLog } from "@/infrastructure/tournaments/reminder-log.supabase";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, serviceClient, signIn, unique } from "./support/supabase";
import { createTournamentOnSecondDay, tournamentRepository } from "./support/tournaments";

requireLocalSupabase();

test("only the teams still in are reminded of the second day, once", async ({
  page,
  context,
  baseURL,
}) => {
  test.slow();
  const client = serviceClient();
  const players = await Promise.all(
    Array.from({ length: 8 }, (_, index) => createPlayer(unique(`Equipo ${index + 1}`))),
  );
  // Todos quieren los correos menos el último
  const { error } = await client
    .from("profiles")
    .update({ reminder_locale: "es" })
    .in(
      "user_id",
      players.slice(0, 7).map(({ userId }) => userId),
    );
  expect(error).toBeNull();
  const { tournament, matches } = await createTournamentOnSecondDay(players, {
    secondDayInHours: 5,
  });
  const repository = tournamentRepository();
  const entries = await repository.listEntries(tournament);

  const nextSeries = secondDayReminders(tournament, entries, matches, new Date());
  const alive = nextSeries.flatMap(({ entryIds }) =>
    entryIds.map((id) => entries.find((entry) => entry.id === id)!.name),
  );
  expect(alive).toHaveLength(4);

  const sent: ReminderEmail[] = [];
  const notify = createPlayerNoticeSender({
    getRepository: tournamentRepository,
    getOutbox: () => createSupabaseNotificationOutbox(client),
  });
  const tick = async () => {
    await notify(tournament);
    await sendTournamentReminders(
      {
        repository,
        log: createSupabaseReminderLog(client),
        mailer: { sendAll: async (emails) => void sent.push(...emails) },
      },
      tournament,
      new Date(),
    );
  };
  const bells = async () => {
    const { data } = await client
      .from("player_notifications")
      .select("user_id")
      .eq("tournament_id", tournament.id)
      .eq("kind", "second_day");
    return (data ?? []).map(({ user_id: id }) => players.find(({ userId }) => userId === id)!.name);
  };
  await tick();
  await tick();

  expect((await bells()).toSorted()).toEqual(alive.toSorted());
  const mailed = players.slice(0, 7).filter(({ name }) => alive.includes(name));
  expect(sent.map(({ to }) => to).toSorted()).toEqual(mailed.map(({ email }) => email).toSorted());

  // Al ganar su serie y pasar a otra tampoco se repite
  const [upperFinal] = nextSeries;
  const played = await recordMatchResult(repository, tournament, upperFinal!.match.id, {
    scoreA: 2,
    scoreB: 0,
  });
  expect(played.ok).toBe(true);
  await tick();
  expect(await bells()).toHaveLength(4);
  expect(sent).toHaveLength(mailed.length);

  const player = players.find(({ name }) => name === alive[0])!;
  await signIn(context, player, baseURL!);
  await page.goto("/es/tournaments");
  await page.getByRole("button", { name: /^Avisos/ }).click();
  const reminder = page.getByRole("link", { name: `Sigues en ${tournament.name}` });
  await expect(reminder).toContainText(`${alive[0]} vs ${alive[1]}`);
  await expect(reminder).toContainText(/\d{2}:\d{2} \(hora de España\)/);
  await expect(reminder).toHaveAttribute("href", /\/es\/tournaments\/[^/]+\/m\/\d+$/);
});
