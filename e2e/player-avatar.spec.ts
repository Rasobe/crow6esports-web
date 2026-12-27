import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, serviceClient, signIn, unique } from "./support/supabase";

requireLocalSupabase();

const OLD_AVATAR = "https://cdn.discordapp.com/avatars/1/a_00000000000000000000000000000001.gif";
const NEW_AVATAR = "https://cdn.discordapp.com/avatars/1/00000000000000000000000000000002.png";
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("a player who changes their Discord photo gets it back on their profile", async ({
  page,
  context,
  baseURL,
}) => {
  const player = await createPlayer(unique("Zorro"), { verified: false });
  const client = serviceClient();
  const { data } = await client
    .from("profiles")
    .update({ avatar_url: OLD_AVATAR })
    .eq("user_id", player.userId)
    .select("public_id")
    .single();
  const profile = `/es/community/${data!.public_id}`;

  // Discord ya no tiene la foto antigua
  await page.route("https://cdn.discordapp.com/**", (route) =>
    route.request().url().includes("/a_")
      ? route.fulfill({ status: 404 })
      : route.fulfill({ contentType: "image/png", body: PIXEL }),
  );

  await page.goto(profile);
  await expect(page.locator(".player-hero__initial")).toHaveText("Z");
  await expect(page.locator(".player-hero__avatar")).toHaveCount(0);

  // Vuelve a entrar con Discord, que manda la nueva
  await client.auth.admin.updateUserById(player.userId, {
    user_metadata: { full_name: player.name, avatar_url: NEW_AVATAR },
  });
  await signIn(context, player, baseURL!);
  const session = page.waitForResponse("**/api/players/session");
  await page.goto("/es");
  await session;

  await page.goto(profile);
  await expect(page.locator(".player-hero__avatar")).toHaveAttribute("src", NEW_AVATAR);
  await expect(page.locator(".player-hero__initial")).toHaveCount(0);
});
