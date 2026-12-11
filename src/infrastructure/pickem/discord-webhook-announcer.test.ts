import { afterEach, describe, expect, it, vi } from "vitest";
import { createDiscordWebhookAnnouncer } from "./discord-webhook-announcer";

const sentBody = (fetchMock: ReturnType<typeof vi.fn>) =>
  JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string);

describe("Discord webhook announcer", () => {
  afterEach(() => vi.unstubAllGlobals());

  const stubFetch = () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };

  it("mentions only the Pick'em role when asked to ping", async () => {
    const fetchMock = stubFetch();
    await createDiscordWebhookAnnouncer("https://hook", "123").publish("Hola", { ping: true });
    expect(sentBody(fetchMock)).toEqual({
      content: "<@&123>\nHola",
      allowed_mentions: { parse: [], roles: ["123"] },
    });
  });

  it("never mentions anyone otherwise", async () => {
    const fetchMock = stubFetch();
    await createDiscordWebhookAnnouncer("https://hook", "123").publish("Resumen");
    await createDiscordWebhookAnnouncer("https://hook").publish("Hola", { ping: true });
    for (const call of fetchMock.mock.calls) {
      const body = JSON.parse((call[1] as RequestInit).body as string);
      expect(body.allowed_mentions).toEqual({ parse: [] });
      expect(body.content).not.toContain("<@&");
    }
  });
});
