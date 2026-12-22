import { navigationConfig } from "../config/navigation";
import { expect, test } from "@playwright/test";

test("redirects trailing slashes to the canonical URL with a 301", async ({ request }) => {
  const response = await request.get("/es/team/?ref=test", { maxRedirects: 0 });

  expect(response.status()).toBe(301);
  expect(response.headers().location).toBe("/es/team?ref=test");
});

test("serves the language roots without a redirect", async ({ request }) => {
  for (const path of ["/es", "/en"]) {
    expect((await request.get(path, { maxRedirects: 0 })).status()).toBe(200);
  }
});

test("sends old addresses without a language to a page that exists", async ({ request }) => {
  for (const [path, target] of [
    ["/tryouts", "/en/join/player"],
    ["/pickem", "/en/predictions"],
  ] as const) {
    const response = await request.get(path, { headers: { "Accept-Language": "en-US" } });
    expect(response.status(), path).toBe(200);
    expect(new URL(response.url()).pathname).toBe(target);
  }
});

test("returns a real 404 for URLs that never existed", async ({ request }) => {
  for (const path of ["/es/home", "/home"]) {
    expect((await request.get(path, { maxRedirects: 0 })).status()).toBe(404);
  }
});

test("shows a helpful not found page that search engines skip", async ({ page }) => {
  const response = await page.goto("/es/no-existe");

  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Página no encontrada" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  const links = page.getByRole("navigation", { name: "Páginas principales" });
  await expect(links.getByRole("link")).toHaveCount(navigationConfig.links.length);
  await expect(page.getByRole("link", { name: "Volver al inicio" })).toHaveAttribute("href", "/es");
});
