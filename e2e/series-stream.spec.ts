import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, serviceClient, unique } from "./support/supabase";
import { createLiveSoloTournament } from "./support/tournaments";

requireLocalSupabase();

test("the series page plays the stream while the series is on air", async ({ page }) => {
  const ana = await createPlayer(unique("Ana"));
  const bea = await createPlayer(unique("Bea"));
  const { tournament, matches } = await createLiveSoloTournament([ana, bea]);
  const db = serviceClient();
  const { error } = await db
    .from("tournaments")
    .update({ stream_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" })
    .eq("id", tournament.id);
  expect(error).toBeNull();

  await page.goto(`/es/tournaments/${tournament.slug}/m/1`);
  const player = page.getByTitle(`Retransmisión de ${tournament.name}`);
  await expect(player).toHaveCount(0);

  const onAir = await db
    .from("tournament_broadcasts")
    .upsert({ tournament_id: tournament.id, match_id: matches[0]!.id });
  expect(onAir.error).toBeNull();
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Esta serie se está retransmitiendo en directo" }),
  ).toBeVisible();
  // El reproductor puede dejar cookies: no se carga hasta pulsar
  await expect(player).toHaveCount(0);
  await page.getByRole("button", { name: "Ver el directo" }).click();
  await expect(player).toHaveAttribute(
    "src",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1",
  );
});
