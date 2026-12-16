import { describe, expect, it, vi } from "vitest";
import type { ChatModeration, ModeratedMessage } from "@/domain/tournaments/chat-moderation";
import { dismissReports, muteAuthor, showMessage, unmutePlayer } from "./chat-moderation";

const MESSAGE: ModeratedMessage = {
  id: 7,
  matchId: "m1",
  userId: "u1",
  author: "Rival",
  isHidden: false,
};
const TARGET = { tournamentId: "t", messageId: 7, adminEmail: "admin@crow6.test" };

const createModeration = (message: ModeratedMessage | null = MESSAGE, muted: string[] = []) =>
  ({
    findMessage: vi.fn(async () => message),
    setHidden: vi.fn(async () => {}),
    resolveReports: vi.fn(async () => {}),
    mute: vi.fn(async () => {}),
    unmute: vi.fn(async () => {}),
    listReports: async () => [],
    listMuted: vi.fn(async () =>
      muted.map((userId) => ({
        userId,
        name: "Rival",
        mutedAt: "2027-01-10T19:00:00.000Z",
        mutedBy: "admin@crow6.test",
        reason: null,
      })),
    ),
  }) satisfies ChatModeration;

describe("moderación del chat", () => {
  it("no silencia a un admin ni dos veces al mismo jugador", async () => {
    expect(await muteAuthor(createModeration({ ...MESSAGE, userId: null }), TARGET, "x")).toEqual({
      ok: false,
      error: "not_mutable",
    });
    const already = createModeration(MESSAGE, ["u1"]);
    expect(await muteAuthor(already, TARGET, "Insultos")).toMatchObject({ summary: null });
    expect(already.mute).not.toHaveBeenCalled();
  });

  it("al silenciar da por revisados los reportes del mensaje", async () => {
    const moderation = createModeration();
    expect(await muteAuthor(moderation, TARGET, "Insultos")).toEqual({
      ok: true,
      matchId: "m1",
      summary: "Silencia a Rival en el chat del torneo",
    });
    expect(moderation.resolveReports).toHaveBeenCalledWith(7, TARGET.adminEmail);
  });

  it("descartar deja el mensaje como estaba", async () => {
    const moderation = createModeration();
    await dismissReports(moderation, TARGET);
    expect(moderation.setHidden).not.toHaveBeenCalled();
    expect(moderation.resolveReports).toHaveBeenCalledOnce();
  });

  it("vuelve a mostrar solo lo que estaba oculto", async () => {
    expect(await showMessage(createModeration(), TARGET)).toMatchObject({ summary: null });
    const hidden = createModeration({ ...MESSAGE, isHidden: true });
    await showMessage(hidden, TARGET);
    expect(hidden.setHidden).toHaveBeenCalledWith(7, false, TARGET.adminEmail);
  });

  it("solo quita el silencio a quien lo tiene", async () => {
    expect(await unmutePlayer(createModeration(), { tournamentId: "t", userId: "u1" })).toEqual({
      ok: false,
      error: "not_muted",
    });
    const moderation = createModeration(MESSAGE, ["u1"]);
    expect(await unmutePlayer(moderation, { tournamentId: "t", userId: "u1" })).toMatchObject({
      summary: "Deja volver a escribir a Rival en el chat",
    });
    expect(moderation.unmute).toHaveBeenCalledWith("t", "u1");
  });
});
