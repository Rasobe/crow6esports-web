import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";

requireLocalSupabase();

test("the health check reaches the database and is never cached", async ({ request }) => {
  const response = await request.get("/api/health");
  // 503 solo si algún cron local está parado: lo que importa aquí es que la base responda
  expect([200, 503]).toContain(response.status());
  expect(response.headers()["cache-control"]).toBe("no-store");
  expect(await response.json()).toMatchObject({ database: "ok" });
  expect((await request.post("/api/health")).status()).toBe(405);
});
