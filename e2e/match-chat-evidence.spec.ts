import { randomUUID } from "node:crypto";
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
  await expect(chat.locator("[data-chosen]")).toContainText("insulto.png");
  await expect(chat.locator("[data-chosen] canvas")).toBeVisible();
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
  expect(opened.headers()["content-type"]).toBe("image/webp");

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

test("each team can send ten files per match, even at the same time", async ({
  browser,
  baseURL,
}) => {
  const ana = await createPlayer(unique("Ana"));
  const bea = await createPlayer(unique("Bea"));
  const { tournament } = await createLiveSoloTournament([ana, bea]);
  const client = serviceClient();
  const { data: match } = await client
    .from("tournament_matches")
    .select("id, entry_a_id, entry_b_id")
    .eq("tournament_id", tournament.id)
    .single();
  const { data: entry } = await client
    .from("tournament_entry_players")
    .select("entry_id")
    .eq("user_id", ana.userId)
    .in("entry_id", [match!.entry_a_id, match!.entry_b_id])
    .single();
  // Ocho ya mandados hace rato: quedan dos
  const { error } = await client.from("tournament_messages").insert(
    Array.from({ length: 8 }, () => ({
      match_id: match!.id,
      entry_id: entry!.entry_id,
      user_id: ana.userId,
      author_name: "Ana",
      body: "",
      file_name: `${match!.id}-chat-${randomUUID()}.jpg`,
      created_at: new Date(Date.now() - 60_000).toISOString(),
    })),
  );
  expect(error).toBeNull();

  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  await signIn(context, ana, baseURL!);
  const page = await context.newPage();
  await page.goto(`/es/tournaments/${tournament.slug}/m/1`);
  const chat = page.locator("match-chat");
  await expect(chat).toBeVisible();

  const statuses = await page.evaluate(async (matchId) => {
    const send = () => {
      const form = new FormData();
      form.set("match", matchId);
      form.set("file", new File([new Uint8Array([0xff, 0xd8, 0xff, 0])], "a.jpg"));
      return fetch("/api/tournaments/chat", { method: "POST", body: form });
    };
    const responses = await Promise.all(Array.from({ length: 4 }, send));
    return responses.map(({ status }) => status).sort();
  }, match!.id);
  expect(statuses).toEqual([204, 204, 409, 409]);
  // Los rechazados no dejan nada guardado: los ocho primeros no tenían fichero
  const { data: stored } = await client.storage
    .from("tournament-evidence")
    .list("", { search: match!.id });
  expect(stored).toHaveLength(2);

  await chat
    .locator("input[type=file]")
    .setInputFiles({ name: "otra.png", mimeType: "image/png", buffer: await page.screenshot() });
  await chat.getByPlaceholder("Escribe un mensaje").fill("Falta esta");
  await chat.getByRole("button", { name: "Enviar" }).click();
  await expect(page.locator("toast-region")).toContainText("máximo de 10 archivos");
  await expect(chat.locator("[data-chosen]")).toBeHidden();
  // El texto se puede mandar igual, y el rival conserva sus diez
  await chat.getByRole("button", { name: "Enviar" }).click();
  await expect(chat.getByText("Falta esta")).toBeVisible();
});

test("a screenshot that weighs too much is reduced until it fits", async ({ browser, baseURL }) => {
  const ana = await createPlayer(unique("Ana"));
  const { tournament } = await createLiveSoloTournament([ana, await createPlayer(unique("Bea"))]);
  const context = await browser.newContext({ baseURL });
  await signIn(context, ana, baseURL!);
  const page = await context.newPage();
  await page.goto(`/es/tournaments/${tournament.slug}/m/1`);
  const input = page.locator("match-chat input[type=file]");
  // Ruido: lo que peor se comprime
  const size = await input.evaluate(async (element: HTMLInputElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = 2560;
    canvas.height = 1440;
    const brush = canvas.getContext("2d")!;
    const pixels = brush.createImageData(canvas.width, canvas.height);
    for (let i = 0; i < pixels.data.length; i++) {
      pixels.data[i] = i % 4 === 3 ? 255 : Math.random() * 256;
    }
    brush.putImageData(pixels, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob!], "ruido.png", { type: "image/png" }));
    element.files = transfer.files;
    element.dispatchEvent(new Event("change", { bubbles: true }));
    return blob!.size;
  });
  expect(size).toBeGreaterThan(4 * 1024 * 1024);
  const send = page.locator("match-chat").getByRole("button", { name: "Enviar" });
  await expect(send).toBeEnabled();
  await send.click();
  await expect(page.getByRole("link", { name: "Ver captura" })).toBeVisible();
});
