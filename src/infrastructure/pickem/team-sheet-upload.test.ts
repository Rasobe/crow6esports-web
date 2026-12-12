import { describe, expect, it } from "vitest";
import { decodeSheet, previewTeamSheet, teamsTemplateResponse } from "./team-sheet-upload";

const ORIGIN = "https://crow6esports.com";
const HEADER = "club;tag;region;logo_url;jugador1;mmr1;jugador2;mmr2;jugador3;mmr3";

const upload = (content: BlobPart | null, origin = ORIGIN) => {
  const form = new FormData();
  if (content !== null) form.set("sheet", new File([content], "equipos.csv"));
  return new Request(`${ORIGIN}/admin/pickem/brsl/import`, {
    method: "POST",
    headers: { Origin: origin },
    body: form,
  });
};

describe("decodeSheet", () => {
  it("reads UTF-8 and falls back to the Windows encoding Excel uses", () => {
    expect(decodeSheet(new TextEncoder().encode("Región").buffer)).toBe("Región");
    expect(decodeSheet(new Uint8Array([0x52, 0x65, 0x67, 0x69, 0xf3, 0x6e]).buffer)).toBe("Región");
  });
});

describe("previewTeamSheet", () => {
  it("only accepts uploads from the panel", async () => {
    expect(await previewTeamSheet(upload(HEADER, "https://evil.example"))).toEqual({
      kind: "forbidden",
    });
  });

  it("asks for a file when none came", async () => {
    expect(await previewTeamSheet(upload(null))).toEqual({ kind: "missing" });
  });

  it("previews the teams in seed order with the sheet to confirm", async () => {
    const csv = `${HEADER}\nLow;;EU;;a;1400;b;1400;c;1400\nHigh;;EU;;d;1700;e;1700;f;1700\n`;
    const preview = await previewTeamSheet(upload(csv));
    expect(preview).toMatchObject({
      kind: "checked",
      ok: true,
      csv,
      teams: [
        { name: "High", seed: 1, averageMmr: 1700 },
        { name: "Low", seed: 2, averageMmr: 1400 },
      ],
    });
  });

  it("explains a sheet it cannot read", async () => {
    expect(await previewTeamSheet(upload("club;region\nA;EU"))).toMatchObject({
      kind: "unreadable",
      error: "csv_headers",
    });
  });
});

describe("teamsTemplateResponse", () => {
  it("downloads as a CSV file", () => {
    const response = teamsTemplateResponse();
    expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toContain("plantilla-equipos.csv");
  });
});
