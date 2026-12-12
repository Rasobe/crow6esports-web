import { describe, expect, it } from "vitest";
import { checkTeamImport } from "@/domain/pickem/team-import";
import { CSV_MAX_BYTES, parseCsv, readTeamCsv, teamsTemplateCsv } from "./team-csv";

const HEADER =
  "club;tag;region;logo_url;jugador1;mmr1;jugador2;mmr2;jugador3;mmr3;suplente;mmr_suplente";

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, line breaks inside cells and CRLF", () => {
    const records = parseCsv(
      'a;"b;c";"say ""hi"""\r\n"multi\nline";x;y\r\n\r\n;;\r\nlast;1;2',
      ";",
    );
    expect(records).toEqual([
      { line: 1, cells: ["a", "b;c", 'say "hi"'] },
      { line: 2, cells: ["multi\nline", "x", "y"] },
      { line: 6, cells: ["last", "1", "2"] },
    ]);
  });
});

describe("teamsTemplateCsv", () => {
  it("is a semicolon sheet with BOM that reads back as a valid team", () => {
    const template = teamsTemplateCsv();
    expect(template.startsWith("﻿")).toBe(true);
    const read = readTeamCsv(template);
    expect(read.ok && checkTeamImport(read.rows)).toMatchObject({
      ok: true,
      teams: [{ name: "Crow 6 eSports", tag: "C6", playerMmr: [1650, 1590, 1610] }],
    });
  });
});

describe("readTeamCsv", () => {
  it("reads comma sheets from Google Sheets with accented and aliased headers", () => {
    const read = readTeamCsv(
      "Equipo,Región,Player1,MMR1,Player2,MMR2,Player3,MMR3\nAlpha,EU,A,1500,B,1600,C,1700\n",
    );
    expect(read).toEqual({
      ok: true,
      rows: [
        {
          line: 2,
          club: "Alpha",
          tag: "",
          region: "EU",
          logoUrl: "",
          players: [
            { name: "A", mmr: "1500" },
            { name: "B", mmr: "1600" },
            { name: "C", mmr: "1700" },
            { name: "", mmr: "" },
          ],
        },
      ],
    });
  });

  it("honours the Excel sep= line and keeps the sheet line numbers", () => {
    const read = readTeamCsv(`sep=,\n${HEADER.replaceAll(";", ",")}\nAlpha,,EU,,A,1,B,1,C,1,,\n`);
    expect(read.ok && read.rows[0]).toMatchObject({ line: 3, club: "Alpha" });
  });

  it("lists the required columns that are missing", () => {
    expect(readTeamCsv("club;region;jugador1\nA;EU;x")).toEqual({
      ok: false,
      error: "csv_headers",
      missing: ["mmr1", "jugador2", "mmr2", "jugador3", "mmr3"],
    });
  });

  it("refuses empty, oversized and overcrowded sheets", () => {
    expect(readTeamCsv(`${HEADER}\n`)).toEqual({ ok: false, error: "csv_empty" });
    expect(readTeamCsv("")).toEqual({ ok: false, error: "csv_empty" });
    expect(readTeamCsv("x".repeat(CSV_MAX_BYTES + 1))).toEqual({ ok: false, error: "csv_too_big" });
    const rows = Array.from({ length: 65 }, (_, i) => `T${i};;EU;;a;1;b;1;c;1;;`).join("\n");
    expect(readTeamCsv(`${HEADER}\n${rows}`)).toEqual({ ok: false, error: "csv_too_many" });
  });
});
