import { expect, test } from "@playwright/test";

test("loads the YouTube player only after pressing play", async ({ page }) => {
  await page.goto("/es", { waitUntil: "networkidle" });

  const player = page.locator("video-player");
  await player.scrollIntoViewIfNeeded();
  await expect(player.locator("iframe")).toHaveCount(0);

  await player.getByRole("button").click();

  const frame = player.locator("iframe");
  await expect(frame).toHaveCount(1);
  await expect(frame).toHaveAttribute(
    "src",
    /^https:\/\/www\.youtube-nocookie\.com\/embed\/.+autoplay=1/,
  );
});

test("plays the jersey video muted and lets the user pause it", async ({ page }) => {
  await page.goto("/es/store", { waitUntil: "networkidle" });

  const video = page.locator("jersey-gallery video");
  await video.scrollIntoViewIfNeeded();
  await expect(video).toHaveJSProperty("muted", true);
  await expect
    .poll(() => video.evaluate((element: HTMLVideoElement) => element.paused))
    .toBe(false);

  await page.getByRole("button", { name: "Pausar vídeo" }).click();
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);
  await expect(page.getByRole("button", { name: "Reproducir vídeo" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("switches the store stage between the video and the product photos", async ({ page }) => {
  await page.goto("/es/store", { waitUntil: "networkidle" });

  const video = page.locator("jersey-gallery video");
  await video.scrollIntoViewIfNeeded();
  await expect
    .poll(() => video.evaluate((element: HTMLVideoElement) => element.paused))
    .toBe(false);

  await page.getByRole("tab", { name: "Frontal" }).click();
  await expect(page.getByRole("tab", { name: "Frontal" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel").locator("img:visible")).toHaveCount(1);
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);

  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Espalda" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("tab", { name: "Vídeo" }).click();
  await expect
    .poll(() => video.evaluate((element: HTMLVideoElement) => element.paused))
    .toBe(false);
});

test.describe("store video reached through client-side navigation", () => {
  // En un portátil el escenario queda casi todo bajo el pliegue al llegar
  test.use({ viewport: { width: 1280, height: 720 } });

  test("starts playing every time, including when revisiting the store", async ({ page }) => {
    const isPlaying = () =>
      page.locator("jersey-gallery video").evaluate((video: HTMLVideoElement) => !video.paused);
    // La tienda no está en el menú: un enlace cualquiera pasa igual por el ClientRouter
    const openWithRouter = async (route: string) => {
      await page.evaluate((href) => {
        const link = document.createElement("a");
        link.href = href;
        link.textContent = href;
        link.dataset.testLink = "";
        link.style.cssText = "position:fixed;bottom:0;left:0;z-index:2147483647";
        document.body.append(link);
      }, route);
      await page.locator(`a[data-test-link][href="${route}"]`).click();
      await page.waitForURL(`**${route}`);
    };

    await page.goto("/es", { waitUntil: "networkidle" });

    await openWithRouter("/es/store");
    await expect.poll(isPlaying).toBe(true);

    await openWithRouter("/es/coaching");
    await openWithRouter("/es/store");
    await expect.poll(isPlaying).toBe(true);
  });
});
