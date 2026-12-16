import { describe, expect, it, vi } from "vitest";
import type { NotificationInbox } from "@/domain/players/notification";
import { listNotifications, markNotificationsRead } from "./notification-handlers";

const ORIGIN = "https://crow6.test";
const inbox = () =>
  ({
    list: vi.fn(async () => []),
    countUnread: vi.fn(async () => 0),
    markAllRead: vi.fn(async () => {}),
  }) satisfies NotificationInbox;
const post = (origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/players/notifications`, { method: "POST", headers: { origin } });

describe("avisos de la campana", () => {
  it("lista los últimos solo con sesión", async () => {
    const own = inbox();
    const response = await listNotifications(own);
    expect(await response.json()).toEqual({ notifications: [] });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(own.list).toHaveBeenCalledWith(20);
    expect((await listNotifications(null)).status).toBe(401);
  });

  it("los marca como leídos solo desde la web", async () => {
    const own = inbox();
    expect((await markNotificationsRead(post(), own)).status).toBe(204);
    expect((await markNotificationsRead(post("https://malo.test"), own)).status).toBe(403);
    expect((await markNotificationsRead(post(), null)).status).toBe(401);
    expect(own.markAllRead).toHaveBeenCalledOnce();
  });
});
