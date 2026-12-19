import { describe, expect, it, vi } from "vitest";
import type { RecruitmentRepository } from "@/domain/tryouts/recruitment-path";
import { createRecruitmentHandler } from "./recruitment-handler";

const ORIGIN = "https://crow6esports.com";

const post = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/admin/recruitment`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: origin },
    body: new URLSearchParams(fields),
  });

function setup(update = vi.fn().mockResolvedValue(undefined)) {
  const repository = { list: vi.fn(), update } as unknown as RecruitmentRepository;
  return { handle: createRecruitmentHandler({ getRepository: () => repository }), update };
}

const location = (response: Response) => response.headers.get("Location");

describe("recruitment handler", () => {
  it("opens a path with its closing date and texts", async () => {
    const { handle, update } = setup();
    const response = await handle(
      post({
        path: "player",
        isOpen: "on",
        closesOn: "2027-01-10",
        summaryEs: " Buscamos 2v2 ",
        summaryEn: "",
      }),
    );
    expect(update).toHaveBeenCalledWith({
      path: "player",
      isOpen: true,
      closesOn: "2027-01-10",
      summary: { es: "Buscamos 2v2", en: null },
    });
    expect(location(response)).toBe("/admin/join?saved=player#path-player");
  });

  it("closes a path when the box is unticked", async () => {
    const { handle, update } = setup();
    await handle(post({ path: "staff", closesOn: "" }));
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ isOpen: false, closesOn: null }));
  });

  it("reports invalid data and refuses other origins", async () => {
    const { handle, update } = setup();
    expect(location(await handle(post({ path: "boss" })))).toBe("/admin/join?error=invalid");
    expect(location(await handle(post({ path: "game", closesOn: "mañana" })))).toBe(
      "/admin/join?error=invalid_date#path-game",
    );
    expect((await handle(post({ path: "game" }, "https://evil.example"))).status).toBe(403);
    expect(update).not.toHaveBeenCalled();
  });

  it("reports a failed save", async () => {
    const { handle } = setup(vi.fn().mockRejectedValue(new Error("down")));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(location(await handle(post({ path: "creator" })))).toBe(
      "/admin/join?error=failed#path-creator",
    );
  });
});
