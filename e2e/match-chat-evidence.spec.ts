import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, serviceClient, signIn, unique } from "./support/supabase";
import { createLiveSoloTournament } from "./support/tournaments";

requireLocalSupabase();

test("players share proof in the match chat and nobody else can open it", async ({
  browser,
  baseURL,
}) => {
  const ana = await createPlayer(unique("Ana"));
  const bea = await createPlayer(unique("Bea"));
  const eve = await createPlayer(unique("Eve"));
  const { tournament } = await createLiveSoloTournament([ana, bea]);
  const openAs = async (player: typeof ana) => {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    await signIn(context, player, baseURL!);
    const page = await context.newPage();
    await page.goto(`/es/tournaments/${tournament.slug}/m/1`);
    return page;
  };

  const anaPage = await openAs(ana);
  const chat = anaPage.locator("match-chat");
  await expect(chat).toBeVisible();
  const picker = chat.locator("input[type=file]");
  const send = chat.getByRole("button", { name: "Enviar" });

  await picker.setInputFiles({
    name: "nota.replay",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("no es una repetición"),
  });
  await send.click();
  await expect(chat.getByRole("alert")).toContainText("Ese archivo no vale");
  await chat.getByRole("button", { name: "Quitar" }).click();
  await expect(chat.locator("[data-chosen]")).toBeHidden();

  const screenshot = await anaPage.screenshot();
  await picker.setInputFiles({ name: "insulto.png", mimeType: "image/png", buffer: screenshot });
  await expect(chat.locator("[data-chosen] span")).not.toBeEmpty();
  await chat.getByPlaceholder("Escribe un mensaje").fill("Clip: https://medal.tv/clips/1.");
  await send.click();
  await expect(chat.getByRole("link", { name: "Ver captura" })).toBeVisible();
  await expect(chat.locator("[data-chosen]")).toBeHidden();

  const beaPage = await openAs(bea);
  const received = beaPage.locator("match-chat");
  await expect(received.getByRole("link", { name: "https://medal.tv/clips/1" })).toHaveAttribute(
    "href",
    "https://medal.tv/clips/1",
  );
  const file = await received.getByRole("link", { name: "Ver captura" }).getAttribute("href");
  const opened = await beaPage.request.get(file!);
  expect(opened.status()).toBe(200);
  expect(opened.headers()["content-type"]).toBe("image/jpeg");

  const evePage = await openAs(eve);
  expect((await evePage.request.get(file!)).status()).toBe(404);

  // Oculto por el staff: ni el texto ni la captura
  const name = file!.split("/").pop()!;
  const { error } = await serviceClient()
    .from("tournament_messages")
    .update({ hidden_at: new Date().toISOString(), hidden_by: "e2e" })
    .eq("file_name", name);
  expect(error).toBeNull();
  await expect(received.getByText("Un admin ha ocultado este mensaje.")).toBeVisible();
  await expect(received.getByRole("link", { name: "Ver captura" })).toHaveCount(0);
  expect((await beaPage.request.get(file!)).status()).toBe(404);
});
