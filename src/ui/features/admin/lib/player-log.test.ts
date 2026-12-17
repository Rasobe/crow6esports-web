import { describe, expect, it } from "vitest";
import type { PlayerAdminLogEntry } from "@/domain/players/player-admin";
import { createTranslator } from "@/ui/i18n";
import { describePlayerLog } from "./player-log";

const t = createTranslator("es", "admin.players");
const rank = (value: string) => value.toUpperCase();
const status = (value: string) => `[${value}]`;
const entry = (action: PlayerAdminLogEntry["action"], details: Record<string, unknown>) =>
  ({ id: 1, actor: "ref@crow6.com", action, details, createdAt: "2026-12-17T10:00:00Z" }) as const;

describe("describePlayerLog", () => {
  it("lists the ranks before and after", () => {
    expect(
      describePlayerLog(
        entry("ranks", {
          before: [{ playlist: "1v1", rank: "diamond_1", mmr: null }],
          after: [
            { playlist: "1v1", rank: "diamond_1", mmr: null },
            { playlist: "2v2", rank: "champion_1", mmr: 1200 },
          ],
          verified: true,
        }),
        t,
        rank,
        status,
      ),
    ).toEqual({
      title: "Cambió sus rangos y los dejó verificados",
      lines: ["2v2: — → CHAMPION_1 (1200)"],
    });
  });

  it("shows the change of status and the reason", () => {
    expect(
      describePlayerLog(
        entry("review", { before: "verified", after: "rejected", reason: "Tracker ajeno" }),
        t,
        rank,
        status,
      ),
    ).toEqual({ title: "Verificación: [verified] → [rejected]", lines: ["Tracker ajeno"] });
  });

  it("only mentions the details that changed", () => {
    const result = describePlayerLog(
      entry("profile", {
        before: { display_name: "Ana", tracker_url: null },
        after: { display_name: "Ana", tracker_url: "https://tracker.gg/x" },
      }),
      t,
      rank,
      status,
    );
    expect(result.lines).toEqual(["RL Tracker: — → https://tracker.gg/x"]);
  });

  it("survives details with an unexpected shape", () => {
    expect(describePlayerLog(entry("ranks", { after: "oops" }), t, rank, status).lines).toEqual([]);
  });
});
