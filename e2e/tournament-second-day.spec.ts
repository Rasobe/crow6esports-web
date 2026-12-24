import { expect, test } from "@playwright/test";
import { signInStaff } from "./support/admin-login";
import { requireLocalSupabase } from "./support/db-test";
import { createTournamentStaff, unique } from "./support/supabase";

requireLocalSupabase();

test("a double elimination tournament leaves its last four series for the second day", async ({
  browser,
  baseURL,
}) => {
  test.slow();
  const admin = await browser.newPage({ baseURL });
  await signInStaff(admin, await createTournamentStaff());

  await admin.goto("/admin/tournaments/new");
  const secondDay = admin.getByLabel("Día 2 (opcional)");
  await admin.locator('select[name="format"]').selectOption("single_elim");
  await expect(secondDay).toBeHidden();
  await admin.locator('select[name="format"]').selectOption("double_elim");
  await admin.locator('input[name="name"]').fill(unique("Copa en dos días"));
  await admin.locator('input[name="startsAt"]').fill("2037-04-18T16:00");
  await admin.locator('input[name="grandFinalReset"]').uncheck();

  // El mismo día no vale
  await secondDay.fill("2037-04-18T20:00");
  await admin.getByRole("button", { name: "Crear" }).click();
  await expect(admin.getByText("El día 2 tiene que ser, como pronto")).toBeVisible();

  await admin.locator('select[name="format"]').selectOption("double_elim");
  await admin.locator('input[name="name"]').fill(unique("Copa en dos días"));
  await admin.locator('input[name="startsAt"]').fill("2037-04-18T16:00");
  await secondDay.fill("2037-04-19T17:00");
  await admin.getByRole("button", { name: "Crear" }).click();
  await expect(admin).toHaveURL(/\/admin\/tournaments\/copa-en-dos-dias/);
  const slug = new URL(admin.url()).pathname.split("/").at(-1)!;

  // El público ve el horario del domingo antes de que haya cuadro
  await admin.getByRole("button", { name: "Abrir inscripción" }).click();
  const visitor = await browser.newPage({ baseURL });
  await visitor.goto(`/es/tournaments/${slug}`);
  const schedule = visitor.getByRole("region", { name: "Fase final: domingo, 19 de abril" });
  await expect(schedule.getByRole("listitem")).toHaveText([
    /17:00\s*Final del cuadro superior/,
    /18:00\s*Semifinal del cuadro inferior/,
    /19:00\s*Final del cuadro inferior/,
    /20:00\s*Gran final/,
  ]);
  await expect(visitor.getByRole("link", { name: "Google Calendar (día 2)" })).toBeVisible();
});
