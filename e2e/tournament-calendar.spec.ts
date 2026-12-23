import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, serviceClient, signIn, unique } from "./support/supabase";
import { createSoloTournament } from "./support/tournaments";

requireLocalSupabase();

test.describe("tournament calendar", () => {
  test("offers Google Calendar and an .ics file with a reminder", async ({ page, request }) => {
    const tournament = await createSoloTournament("registration");
    await page.goto(`/es/tournaments/${tournament.slug}`);

    const google = page.getByRole("link", { name: "Google Calendar" });
    const href = new URL((await google.getAttribute("href"))!);
    expect(href.hostname).toBe("calendar.google.com");
    expect(href.searchParams.get("text")).toBe(tournament.name);

    const ics = page.getByRole("link", { name: /\.ics/ });
    const response = await request.get((await ics.getAttribute("href"))!);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/calendar");
    const body = await response.text();
    expect(body).toContain(`UID:tournament-${tournament.id}@crow6esports.com`);
    expect(body).toContain("TRIGGER:-PT60M");
  });

  test("lists every public tournament in the subscription feed", async ({ page, request }) => {
    const tournament = await createSoloTournament("registration");
    await page.goto("/es/tournaments");
    const subscribe = page.getByRole("link", { name: "Suscribirse al calendario de torneos" });
    expect(await subscribe.getAttribute("href")).toMatch(/^webcal:\/\//);

    const feed = await request.get("/api/tournaments/calendar.ics?l=es");
    expect(feed.status()).toBe(200);
    const body = await feed.text();
    expect(body).toContain("X-WR-CALNAME:Torneos de Crow 6 eSports");
    expect(body).toContain(`UID:tournament-${tournament.id}@crow6esports.com`);
    expect(body).not.toContain("VALARM");
  });

  test("returns 404 for an unknown tournament", async ({ request }) => {
    const response = await request.get("/api/tournaments/calendar.ics?l=es&s=no-existe-zz");
    expect(response.status()).toBe(404);
  });
});

test.describe("email reminders", () => {
  test("a player turns reminders on and off from their account", async ({ browser, baseURL }) => {
    const player = await createPlayer(unique("Recordatorios"));
    const context = await browser.newContext({ baseURL });
    await signIn(context, player, baseURL!);
    const page = await context.newPage();
    const stored = async () => {
      const { data } = await serviceClient()
        .from("profiles")
        .select("reminder_locale")
        .eq("user_id", player.userId)
        .single();
      return (data as { reminder_locale: string | null }).reminder_locale;
    };

    await page.goto("/en/account");
    const box = page.getByLabel("Email me about the tournaments I play in");
    await expect(box).not.toBeChecked();
    await box.check();
    await page.getByRole("button", { name: "Save preference" }).click();
    await expect(page.locator(".toast--success")).toBeVisible();
    await expect(page).toHaveURL(/\/en\/account$/);
    await expect(box).toBeChecked();
    await expect.poll(stored).toBe("en");

    await box.uncheck();
    await page.getByRole("button", { name: "Save preference" }).click();
    await expect(box).not.toBeChecked();
    await expect.poll(stored).toBeNull();
  });
});
