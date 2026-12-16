import { describe, expect, it, vi } from "vitest";
import type { AnnouncementRepository } from "@/domain/tournaments/announcement";
import type { Tournament } from "@/domain/tournaments/tournament";
import { publishAnnouncement, removeAnnouncement } from "./announcements";

const tournament = { id: "t", slug: "copa", name: "Copa", isPrivate: true } as Tournament;
const links = {
  tournament: (slug: string) => `/tournaments/${slug}`,
  match: (slug: string, number: number) => `/tournaments/${slug}/m/${number}`,
  myTournaments: "/account/tournaments",
  account: "/account",
};
const ANNOUNCEMENT = { id: 3, body: "a".repeat(120), createdBy: "x", createdAt: "" };

const setup = (removed: typeof ANNOUNCEMENT | null = ANNOUNCEMENT) => {
  const announcements = {
    list: vi.fn(),
    add: vi.fn(async () => ANNOUNCEMENT),
    remove: vi.fn(async () => removed),
  } satisfies AnnouncementRepository;
  const outbox = {
    deliver: vi.fn(async () => {}),
    notifyUser: vi.fn(),
    withdraw: vi.fn(async () => {}),
  };
  return { announcements, outbox, links };
};

describe("anuncios del staff", () => {
  it("no publica si no hay nadie inscrito a quien avisar", async () => {
    const deps = setup();
    const result = await publishAnnouncement(
      deps,
      { tournament, entries: [{ id: "e1", status: "pending", disqualifiedAt: null }] },
      { body: "Hola", adminEmail: "a" },
    );
    expect(result).toEqual({ ok: false, error: "no_participants" });
    expect(deps.announcements.add).not.toHaveBeenCalled();
  });

  it("en un torneo privado enlaza a Mis torneos y sigue aunque falle la campana", async () => {
    const deps = setup();
    deps.outbox.deliver.mockRejectedValueOnce(new Error("caída"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await publishAnnouncement(
      deps,
      { tournament, entries: [{ id: "e1", status: "accepted", disqualifiedAt: null }] },
      { body: "Hola", adminEmail: "a" },
    );
    expect(result.ok).toBe(true);
    expect(deps.outbox.deliver).toHaveBeenCalledWith("t", [
      expect.objectContaining({ linkPath: "/account/tournaments" }),
    ]);
  });

  it("al borrarlo lo quita también de la campana y resume el texto", async () => {
    const deps = setup();
    const result = await removeAnnouncement(deps, tournament, 3);
    expect(deps.outbox.withdraw).toHaveBeenCalledWith("t:announcement:3");
    expect(result).toEqual({
      ok: true,
      matchId: null,
      summary: `Borra un anuncio: ${"a".repeat(79)}…`,
    });
  });
});
