import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { signInStaff } from "./support/admin-login";
import { requireLocalSupabase } from "./support/db-test";
import { createOpenEvent, pickemRepository } from "./support/pickem";
import { createStaff, serviceClient } from "./support/supabase";

requireLocalSupabase();

test("the staff creates the light copies of logos uploaded before them", async ({
  browser,
  baseURL,
}) => {
  // Un logo como los de antes: el PNG entero, sin su copia pequeña
  const { event, teams } = await createOpenEvent();
  const team = teams[0]!;
  const fileName = `${team.id}-1.png`;
  const { error } = await serviceClient()
    .storage.from("pickem-logos")
    .upload(fileName, await readFile("public/icon-512.png"), { contentType: "image/png" });
  if (error) throw new Error(`pickem-logos: ${error.message}`);
  await pickemRepository().updateTeamLogo(team.id, `/api/pickem/logos/${fileName}`);
  const small = `/api/pickem/logos/${team.id}-1-96.webp`;

  const page = await browser.newPage({ baseURL });
  // Antes, la copia pequeña cae al logo entero
  expect((await page.request.get(small)).headers()["content-type"]).toBe("image/png");

  await signInStaff(page, await createStaff("admin"));
  await page.goto(`/admin/pickem/${event.slug}`);
  await page.getByRole("button", { name: "Generar copias ligeras de los logos (1)" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Copias generadas" })).toHaveText(
    "Copias generadas: 1.",
  );

  const response = await page.request.get(small);
  expect(response.headers()["content-type"]).toBe("image/webp");
  expect((await response.body()).length).toBeLessThan(20 * 1024);
});
