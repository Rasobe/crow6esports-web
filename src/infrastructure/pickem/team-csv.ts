import { IMPORT_MAX_TEAMS, type RawTeamRow } from "@/domain/pickem/team-import";

/** Una hoja de 64 equipos ocupa unos 10 KB: el margen cubre nombres largos y logos. */
export const CSV_MAX_BYTES = 32 * 1024;

export const TEMPLATE_HEADERS = [
  "club",
  "tag",
  "region",
  "logo_url",
  "jugador1",
  "mmr1",
  "jugador2",
  "mmr2",
  "jugador3",
  "mmr3",
  "suplente",
  "mmr_suplente",
] as const;
type Column = (typeof TEMPLATE_HEADERS)[number];

const REQUIRED: readonly Column[] = [
  "club",
  "region",
  "jugador1",
  "mmr1",
  "jugador2",
  "mmr2",
  "jugador3",
  "mmr3",
];

/** Otros nombres que la gente pone a las columnas, ya normalizados. */
const ALIASES: Record<string, Column> = {
  equipo: "club",
  team: "club",
  nombre: "club",
  logo: "logo_url",
  player1: "jugador1",
  player2: "jugador2",
  player3: "jugador3",
  sub: "suplente",
  substitute: "suplente",
  mmr4: "mmr_suplente",
  mmr_sub: "mmr_suplente",
};

const EXAMPLE_ROW = [
  "Crow 6 eSports",
  "C6",
  "EU",
  "",
  "Jugador A",
  "1650",
  "Jugador B",
  "1590",
  "Jugador C",
  "1610",
  "",
  "",
];

const BOM = "﻿";

/** Punto y coma y BOM: así Excel en español la abre en columnas y con tildes. */
export const teamsTemplateCsv = () =>
  `${BOM}${TEMPLATE_HEADERS.join(";")}\r\n${EXAMPLE_ROW.join(";")}\r\n`;

export type TeamCsvRead =
  | { ok: true; rows: RawTeamRow[] }
  | { ok: false; error: "csv_too_big" | "csv_empty" | "csv_too_many" }
  | { ok: false; error: "csv_headers"; missing: string[] };

interface CsvRecord {
  line: number;
  cells: string[];
}

/** El separador que más aparece en la cabecera, fuera de comillas. */
function detectDelimiter(text: string): string {
  const header = text.slice(0, text.search(/\r?\n|$/));
  const count = (char: string) => header.replace(/"[^"]*"/g, "").split(char).length;
  return count(";") >= count(",") ? ";" : ",";
}

/** CSV con comillas dobles (`""` escapa una comilla) y saltos de línea dentro de las celdas. */
export function parseCsv(text: string, delimiter: string): CsvRecord[] {
  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let recordLine = 1;
  const endRecord = () => {
    cells.push(cell);
    if (cells.some((value) => value.trim() !== "")) records.push({ line: recordLine, cells });
    cells = [];
    cell = "";
  };
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === "\n") line++;
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (char === delimiter) {
      cells.push(cell);
      cell = "";
    } else if (char === "\n") {
      endRecord();
      recordLine = line;
    } else if (char !== "\r") cell += char;
  }
  endRecord();
  return records;
}

const normalizeHeader = (header: string) =>
  header
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

const toColumn = (header: string): Column | undefined => {
  const name = normalizeHeader(header);
  return (TEMPLATE_HEADERS as readonly string[]).includes(name) ? (name as Column) : ALIASES[name];
};

function toRow(record: CsvRecord, index: Map<Column, number>): RawTeamRow {
  const cell = (column: Column) => record.cells[index.get(column) ?? -1] ?? "";
  return {
    line: record.line,
    club: cell("club"),
    tag: cell("tag"),
    region: cell("region"),
    logoUrl: cell("logo_url"),
    players: [
      { name: cell("jugador1"), mmr: cell("mmr1") },
      { name: cell("jugador2"), mmr: cell("mmr2") },
      { name: cell("jugador3"), mmr: cell("mmr3") },
      { name: cell("suplente"), mmr: cell("mmr_suplente") },
    ],
  };
}

/** Lee la hoja de equipos: separador `;` o `,`, con o sin BOM y con la línea `sep=` de Excel. */
export function readTeamCsv(raw: string): TeamCsvRead {
  if (new TextEncoder().encode(raw).length > CSV_MAX_BYTES)
    return { ok: false, error: "csv_too_big" };
  let text = raw.startsWith(BOM) ? raw.slice(1) : raw;
  const sep = /^sep=(.)\r?\n/i.exec(text);
  if (sep) text = text.slice(sep[0].length);
  const [header, ...records] = parseCsv(text, sep?.[1] ?? detectDelimiter(text));
  if (!header || records.length === 0) return { ok: false, error: "csv_empty" };
  if (records.length > IMPORT_MAX_TEAMS) return { ok: false, error: "csv_too_many" };

  const index = new Map<Column, number>();
  header.cells.forEach((name, position) => {
    const column = toColumn(name);
    if (column && !index.has(column)) index.set(column, position);
  });
  const missing = REQUIRED.filter((column) => !index.has(column));
  if (missing.length > 0) return { ok: false, error: "csv_headers", missing };

  // Las líneas cuentan desde el principio del fichero, como las numera la hoja de cálculo
  const offset = sep ? 1 : 0;
  return {
    ok: true,
    rows: records.map((record) => toRow({ ...record, line: record.line + offset }, index)),
  };
}
