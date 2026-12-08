import "server-only";
import ExcelJS from "exceljs";
import { DEVICE_TYPES, STATUSES, type Status } from "@/lib/constants";

/** Columns as the team's existing Excel sheet names them, plus a few extras. */
export const SHEET_COLUMNS = [
  { key: "name", header: "Name", width: 26 },
  { key: "department", header: "Department", width: 16 },
  { key: "asset_tag", header: "Asset Tag", width: 14 },
  { key: "computer_name", header: "Computer Name", width: 18 },
  { key: "model", header: "Model", width: 26 },
  { key: "serial_number", header: "Serial #", width: 18 },
  { key: "device_type", header: "Device", width: 12 },
  { key: "status", header: "Status", width: 12 },
  { key: "date_assigned", header: "Date Assigned", width: 14 },
  { key: "purchase_date", header: "Purchase Date", width: 14 },
  { key: "warranty_end", header: "Warranty End", width: 14 },
  { key: "notes", header: "Notes", width: 30 },
] as const;

type ColKey = (typeof SHEET_COLUMNS)[number]["key"];

const ALIASES: Record<string, ColKey> = {
  name: "name",
  "assigned to": "name",
  employee: "name",
  user: "name",
  department: "department",
  dept: "department",
  "asset tag": "asset_tag",
  tag: "asset_tag",
  "computer name": "computer_name",
  hostname: "computer_name",
  model: "model",
  "serial #": "serial_number",
  "serial no": "serial_number",
  "serial number": "serial_number",
  serial: "serial_number",
  device: "device_type",
  "device type": "device_type",
  type: "device_type",
  status: "status",
  "date assigned": "date_assigned",
  "purchase date": "purchase_date",
  "warranty end": "warranty_end",
  warranty: "warranty_end",
  notes: "notes",
  remarks: "notes",
};

export type ParsedRow = {
  line: number;
  name: string | null;
  department: string | null;
  asset_tag: string | null;
  computer_name: string | null;
  model: string;
  serial_number: string;
  device_type: string;
  status: Status;
  date_assigned: string | null;
  purchase_date: string | null;
  warranty_end: string | null;
  notes: string | null;
};

export type ParseResult = { rows: ParsedRow[]; errors: { line: number; message: string }[]; missingColumns: string[] };

const STATUS_ALIASES: Record<string, Status> = {
  assigned: "assigned",
  deployed: "assigned",
  "in use": "assigned",
  "it spare": "it_spare",
  spare: "it_spare",
  "it_spare": "it_spare",
  loaned: "loaned",
  loan: "loaned",
  vanilla: "vanilla",
  new: "vanilla",
  "in repair": "in_repair",
  repair: "in_repair",
  "in_repair": "in_repair",
  retired: "retired",
  disposed: "retired",
};

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("text" in v && typeof v.text === "string") return v.text;
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    return "";
  }
  return String(v);
}

export function toDate(raw: string): string | null | "invalid" {
  const s = raw.trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/); // M/D/YYYY like Excel (US)
  if (m) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const d = new Date(Date.UTC(year, Number(m[1]) - 1, Number(m[2])));
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  if (/^\d{5}$/.test(s)) {
    // Excel serial date
    const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86_400_000);
    return d.toISOString().slice(0, 10);
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? "invalid" : new Date(t).toISOString().slice(0, 10);
}

const clip = (s: string, max: number) => {
  const t = s.trim().replace(/\s+/g, " ");
  return t ? t.slice(0, max) : null;
};

function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      out.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    out.push(row);
  }
  return out;
}

export const MAX_IMPORT_ROWS = 5000;

/** Reads a .csv or .xlsx/.xlsm file into rows of cell text. `allSheets` reads every sheet, one after another. */
export async function readGrid(buffer: ArrayBuffer, filename: string, allSheets = false): Promise<string[][]> {
  if (filename.toLowerCase().endsWith(".csv")) {
    return parseCsv(new TextDecoder().decode(buffer).replace(/^﻿/, ""));
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const out: string[][] = [];
  for (const ws of allSheets ? wb.worksheets : wb.worksheets.slice(0, 1)) {
    const grid: string[][] = [];
    ws.eachRow({ includeEmpty: true }, (row, rowNumber) => {
      const values: string[] = [];
      for (let c = 1; c <= ws.columnCount; c++) values.push(cellText(row.getCell(c).value));
      grid[rowNumber - 1] = values;
    });
    out.push(...Array.from(grid, (r) => r ?? []), []);
  }
  return out;
}

export async function parseSpreadsheet(buffer: ArrayBuffer, filename: string): Promise<ParseResult> {
  const grid = await readGrid(buffer, filename);
  if (!grid.some((r) => r.length)) return { rows: [], errors: [{ line: 0, message: "The file is empty." }], missingColumns: [] };

  // Header row: the first row that mentions a serial column.
  const headerIdx = grid.findIndex((r) => r.some((c) => ALIASES[c.trim().toLowerCase()] === "serial_number"));
  if (headerIdx === -1) {
    return { rows: [], errors: [], missingColumns: ["Serial #"] };
  }
  const colMap = new Map<number, ColKey>();
  grid[headerIdx].forEach((h, i) => {
    const key = ALIASES[h.trim().toLowerCase()];
    if (key && ![...colMap.values()].includes(key)) colMap.set(i, key);
  });
  const missingColumns = ["model"].filter((k) => ![...colMap.values()].includes(k as ColKey)).map(() => "Model");

  const rows: ParsedRow[] = [];
  const errors: { line: number; message: string }[] = [];
  const seenSerials = new Set<string>();

  for (let r = headerIdx + 1; r < grid.length; r++) {
    const line = r + 1;
    const rec: Partial<Record<ColKey, string>> = {};
    for (const [i, key] of colMap) rec[key] = grid[r][i] ?? "";
    if (Object.values(rec).every((v) => !v || !v.trim())) continue;
    if (rows.length + errors.length >= MAX_IMPORT_ROWS) {
      errors.push({ line, message: `Only the first ${MAX_IMPORT_ROWS} rows are imported.` });
      break;
    }

    const serial = clip(rec.serial_number ?? "", 80);
    const model = clip(rec.model ?? "", 120);
    if (!serial) {
      errors.push({ line, message: "Missing serial #" });
      continue;
    }
    if (!model) {
      errors.push({ line, message: `Missing model (serial ${serial})` });
      continue;
    }
    if (seenSerials.has(serial.toLowerCase())) {
      errors.push({ line, message: `Serial ${serial} appears twice in the file` });
      continue;
    }

    const name = clip(rec.name ?? "", 120);
    const rawStatus = (rec.status ?? "").trim().toLowerCase();
    let status: Status | undefined = STATUS_ALIASES[rawStatus] ?? (STATUSES as readonly string[]).find((s) => s === rawStatus) as Status | undefined;
    if (!status && rawStatus) {
      errors.push({ line, message: `Unknown status "${rec.status}" (serial ${serial})` });
      continue;
    }
    status ??= name ? "assigned" : "it_spare";
    if ((status === "assigned" || status === "loaned") && !name) {
      errors.push({ line, message: `Status is ${status} but Name is empty (serial ${serial})` });
      continue;
    }

    const dev = (rec.device_type ?? "").trim().toLowerCase();
    const device_type = DEVICE_TYPES.find((d) => d.toLowerCase() === dev) ?? (dev ? "Other" : "Laptop");

    const dates: Record<string, string | null> = {};
    let bad = "";
    for (const k of ["date_assigned", "purchase_date", "warranty_end"] as const) {
      const d = toDate(rec[k] ?? "");
      if (d === "invalid") bad = k.replace("_", " ");
      dates[k] = d === "invalid" ? null : d;
    }
    if (bad) {
      errors.push({ line, message: `Can't read the ${bad} (serial ${serial})` });
      continue;
    }

    seenSerials.add(serial.toLowerCase());
    rows.push({
      line,
      name: status === "assigned" || status === "loaned" ? name : null,
      department: clip(rec.department ?? "", 80),
      asset_tag: clip(rec.asset_tag ?? "", 40),
      computer_name: clip(rec.computer_name ?? "", 63),
      model,
      serial_number: serial,
      device_type,
      status,
      date_assigned: status === "assigned" || status === "loaned" ? dates.date_assigned : null,
      purchase_date: dates.purchase_date,
      warranty_end: dates.warranty_end,
      notes: clip(rec.notes ?? "", 2000),
    });
  }

  return { rows, errors, missingColumns };
}

export type ExportRow = Record<ColKey, string | Date | null>;

export async function buildWorkbook(rows: ExportRow[]) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Asset Inventory";
  const ws = wb.addWorksheet("Assets", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = SHEET_COLUMNS.map((c) => ({ key: c.key, header: c.header, width: c.width }));
  const header = ws.getRow(1);
  header.font = { bold: true };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFC000" } };
  for (const r of rows) ws.addRow(r);
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: SHEET_COLUMNS.length } };
  for (const key of ["date_assigned", "purchase_date", "warranty_end"]) ws.getColumn(key).numFmt = "yyyy-mm-dd";
  return wb.xlsx.writeBuffer();
}

/** Stops Excel from treating a cell as a formula (CSV/formula injection). */
export function safeCell(v: string | null) {
  if (v && /^[=+\-@\t\r]/.test(v)) return `'${v}`;
  return v;
}
