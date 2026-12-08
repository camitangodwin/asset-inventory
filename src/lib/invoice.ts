import "server-only";
import { DEVICE_TYPES } from "@/lib/constants";
import { readGrid } from "@/lib/spreadsheet";

/**
 * Basic (rule-based, no AI) invoice reader. Pulls serial numbers and the model they belong to
 * out of a PDF that has a text layer, an Excel workbook (.xlsx/.xlsm) or a CSV.
 * Scanned PDFs and photos have no text to read: those need typing/pasting the serials instead.
 */

export type DeviceType = (typeof DEVICE_TYPES)[number];

export type InvoiceItem = {
  serial: string;
  model: string;
  device_type: DeviceType;
  /** "labeled" = found next to an S/N label or in a Serial column; "guess" = looks like a serial but wasn't labeled. */
  confidence: "labeled" | "guess";
};

export type InvoiceResult = {
  items: InvoiceItem[];
  invoiceNo: string | null;
  invoiceDate: string | null;
  /** Shown to the user when we couldn't read much. */
  warning: string | null;
};

export const MAX_INVOICE_ITEMS = 1000;

// ---------- device type and model ----------

const DEVICE_RULES: [RegExp, DeviceType][] = [
  [/\btiny\b|\bmicro\b|\bm\d{2,3}q\b|\bmini pc\b|\bnuc\b/i, "Desktop (Tiny)"],
  [
    /thinkpad|latitude|elitebook|probook|zbook|macbook|notebook|laptop|ideapad|yoga|vivobook|zenbook|expertbook|chromebook|travelmate|surface (?:laptop|pro|go)|\bxps\s?1\d|vostro\s?1\d|inspiron\s?1\d/i,
    "Laptop",
  ],
  [/thinkcentre|optiplex|elitedesk|prodesk|desktop|\btower\b|\bsff\b|workstation|precision\s?\d{4}|\bimac\b|mac\s?mini|all[- ]in[- ]one|\baio\b|vostro\s?3\d{3}/i, "Desktop"],
  [/monitor|thinkvision|ultrasharp|\bdisplay\b|\b[ep]\d{4}[hq]?\b/i, "Monitor"],
  [/dock/i, "Docking Station"],
  [/headset|headphone|jabra|plantronics|\bpoly\b|earbud/i, "Headset"],
  [/\bipad\b|tablet|galaxy tab/i, "Tablet"],
  [/iphone|\bphone\b|galaxy\s?[sa]\d/i, "Phone"],
  [/printer|laserjet|officejet|ecotank|imageclass/i, "Printer"],
  [/camera|webcam|\bbrio\b/i, "Camera"],
  [/\bswitch\b|router|access point|firewall|fortigate|meraki|ubiquiti/i, "Network"],
];

export function guessDeviceType(text: string): DeviceType {
  for (const [re, type] of DEVICE_RULES) if (re.test(text)) return type;
  return "Other";
}

const BRAND_RE =
  /\b(lenovo|thinkpad|thinkcentre|thinkvision|dell|latitude|optiplex|precision|hp|hewlett|elitebook|probook|elitedesk|prodesk|zbook|apple|macbook|imac|mac mini|microsoft|surface|asus|acer|samsung|logitech|jabra|poly|cisco|lg|ideapad|yoga|vostro|inspiron|xps)\b/i;

/** Lines that describe a product: they name a brand/series or look like a device. */
function isModelLine(line: string) {
  return BRAND_RE.test(line) || guessDeviceType(line) !== "Other";
}

/** Trims a description line down to the product name. */
function cleanModel(line: string): string {
  let s = line.replace(/\s{2,}/g, "  ").trim();
  const m = s.match(BRAND_RE);
  if (m?.index) s = s.slice(m.index);
  // Cut at the first price/amount-looking column or a serial label.
  s = s.split(/\s{2,}(?=[\d$₱S]|\b(?:qty|pcs|unit)\b)|\b(?:s\/n|serial)\b/i)[0];
  s = s.replace(/\s+(?:qty|quantity|unit price|unit|pcs|amount)\b.*$/i, "");
  // Trailing price like "1,500.00" or a unit word (model numbers like "5450" are kept).
  s = s.replace(/\s+(?:\d{1,3}(?:,\d{3})*\.\d{2}|pcs?|units?|ea|each)$/i, "");
  return s.replace(/\s+/g, " ").trim().slice(0, 120);
}

// ---------- serials ----------

const STOP_WORDS = new Set([
  "SERIAL", "SERIALS", "NUMBER", "NUMBERS", "MODEL", "QTY", "QUANTITY", "TOTAL", "SUBTOTAL", "AMOUNT", "INVOICE",
  "DESCRIPTION", "PRICE", "UNIT", "DATE", "PAGE", "ITEM", "ITEMS", "WARRANTY", "SGD", "USD", "PHP", "GST", "VAT",
]);

/** Serial-looking token: 5–30 chars of A–Z, 0–9 and dashes, with a digit, and not a plain short number or a date. */
export function isSerialToken(raw: string): boolean {
  const t = raw.toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{4,29}$/.test(t)) return false;
  if (!/\d/.test(t)) return false;
  if (STOP_WORDS.has(t)) return false;
  if (/^\d+$/.test(t) && t.length < 8) return false; // quantities, prices, years
  if (/^\d{4}-\d{2}-\d{2}$/.test(t) || /^\d{1,2}-\d{1,2}-\d{2,4}$/.test(t)) return false; // dates
  if (/^-|-$/.test(t)) return false;
  return true;
}

function tokens(text: string): string[] {
  return text
    .split(/[\s,;|]+/)
    .map((t) => t.replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/gi, ""))
    .filter(Boolean);
}

const SERIAL_LABEL =
  /\b(?:s\s?\/\s?n(?:o)?s?|sn|serial\s*(?:no|nos|number|numbers|#)?|service\s*tags?|svc\s*tags?)\b\.?\s*[:#.\-]?\s*/i;

// ---------- metadata ----------

function invoiceDateFrom(text: string): string | null {
  const m = text.match(
    /(?:invoice\s*date|date\s*of\s*invoice|inv\.?\s*date|\bdate)\s*[:.]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2}[\s-][A-Za-z]{3,9}[\s-,]+\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/i
  );
  if (!m) return null;
  const raw = m[1].trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const dmy = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  let d: Date;
  if (dmy) {
    // Singapore/Philippine invoices are usually day/month; switch if that's impossible.
    let [day, month] = [Number(dmy[1]), Number(dmy[2])];
    if (month > 12 && day <= 12) [day, month] = [month, day];
    const year = dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
    d = new Date(Date.UTC(year, month - 1, day));
  } else {
    d = new Date(`${raw.replace(/-/g, " ")} UTC`);
  }
  if (Number.isNaN(d.getTime())) return null;
  const iso = d.toISOString().slice(0, 10);
  return iso >= "2000-01-01" && iso <= "2100-01-01" ? iso : null;
}

function invoiceNoFrom(text: string): string | null {
  const m = text.match(/\b(?:tax\s*)?invoice\s*(?:no\.?|number|#)\s*[:#.]?\s*([A-Z0-9][A-Z0-9\-/]{2,39})/i);
  return m ? m[1] : null;
}

// ---------- readers ----------

/** Finds serials in plain text lines (from a PDF or a sheet with no clear Serial column). */
export function itemsFromLines(lines: string[]): InvoiceItem[] {
  const items: InvoiceItem[] = [];
  let model = "";
  let inSerialBlock = false;
  // A table header like "Description  Qty  Serial No." → later rows carry one serial each.
  let inSerialTable = false;

  const add = (serial: string, confidence: InvoiceItem["confidence"]) => {
    items.push({ serial: serial.toUpperCase(), model, device_type: model ? guessDeviceType(model) : "Other", confidence });
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      inSerialBlock = false;
      continue;
    }
    const label = line.match(SERIAL_LABEL);
    if (label && label.index !== undefined) {
      const before = line.slice(0, label.index);
      if (isModelLine(before)) model = cleanModel(before);
      const after = line.slice(label.index + label[0].length);
      const found = tokens(after).filter(isSerialToken);
      found.forEach((s) => add(s, "labeled"));
      if (!found.length && /\b(?:description|model|item|qty|quantity|product)\b/i.test(line)) inSerialTable = true;
      // "Serial Numbers:" on its own line → the next lines are a list of serials.
      inSerialBlock = true;
      continue;
    }
    const lineTokens = tokens(line);
    const serialish = lineTokens.filter(isSerialToken);
    if (inSerialBlock && serialish.length && serialish.length >= lineTokens.length - 1) {
      serialish.forEach((s) => add(s, "labeled"));
      continue;
    }
    inSerialBlock = false;
    if (inSerialTable && /^(?:sub\s*total|total|grand total|amount due)\b/i.test(line)) inSerialTable = false;
    if (inSerialTable) {
      const cand = serialish.filter((t) => t.length >= 6 && (/[A-Z]/i.test(t) || t.length >= 8));
      const serial = cand.at(-1);
      if (serial) {
        const rest = line.replace(serial, " ");
        if (isModelLine(rest)) model = cleanModel(rest);
        add(serial, "labeled");
        continue;
      }
    }
    if (isModelLine(line)) model = cleanModel(line);
  }

  if (items.length) return items;

  // Nothing was labeled: offer serial-looking tokens on product lines as guesses (unticked in the review).
  model = "";
  for (const raw of lines) {
    const line = raw.trim();
    if (isModelLine(line)) model = cleanModel(line);
    for (const t of tokens(line)) {
      if (isSerialToken(t) && /[A-Z]/i.test(t) && /\d/.test(t) && t.length >= 7 && !model.toUpperCase().includes(t.toUpperCase())) {
        add(t, "guess");
      }
    }
  }
  return items;
}

const SERIAL_HEADERS = /^(?:s\s?\/\s?n(?:o)?s?\.?|sn|serial(?:\s*(?:no\.?|nos\.?|number|numbers|#))?|service\s*tags?)$/i;
/** Model column headers, best first ("Item" is often just a row number, so it comes last). */
const MODEL_HEADERS = [
  /^model(?:\s*name)?$/i,
  /^(?:item|product|part)\s*description$/i,
  /^description$/i,
  /^product(?:\s*name)?$/i,
  /^item(?:\s*name)?$/i,
];
const TYPE_HEADERS = /^(?:device(?:\s*type)?|type|category)$/i;

function itemsFromGrid(grid: string[][]): InvoiceItem[] | null {
  const headerIdx = grid.findIndex((r) => r.some((c) => SERIAL_HEADERS.test(c.trim())));
  if (headerIdx === -1) return null;
  const header = grid[headerIdx].map((c) => c.trim());
  const serialCol = header.findIndex((c) => SERIAL_HEADERS.test(c));
  const modelCol = MODEL_HEADERS.map((re) => header.findIndex((c) => re.test(c))).find((i) => i >= 0) ?? -1;
  const typeCol = header.findIndex((c, i) => i !== modelCol && TYPE_HEADERS.test(c));

  const items: InvoiceItem[] = [];
  let lastModel = "";
  for (const row of grid.slice(headerIdx + 1)) {
    const modelCell = modelCol >= 0 ? (row[modelCol] ?? "").trim() : "";
    if (modelCell) lastModel = cleanModel(modelCell) || modelCell.slice(0, 120);
    const typeCell = typeCol >= 0 ? (row[typeCol] ?? "").trim().toLowerCase() : "";
    const knownType = DEVICE_TYPES.find((d) => d.toLowerCase() === typeCell);
    for (const s of tokens(row[serialCol] ?? "").filter(isSerialToken)) {
      items.push({
        serial: s.toUpperCase(),
        model: lastModel,
        device_type: knownType ?? (lastModel ? guessDeviceType(lastModel) : "Other"),
        confidence: "labeled",
      });
    }
  }
  return items;
}

/** Rebuilds text lines from PDF text items (same baseline → same line; wide gaps → double space). */
async function pdfLines(buffer: ArrayBuffer): Promise<string[]> {
  const { extractTextItems } = await import("unpdf");
  const { items } = await extractTextItems(new Uint8Array(buffer));
  const lines: string[] = [];
  for (const page of items) {
    const rows: { y: number; parts: { x: number; w: number; s: string }[] }[] = [];
    for (const it of page) {
      if (!it.str.trim()) continue;
      const tol = Math.max(2, (it.fontSize || 10) * 0.4);
      let row = rows.find((r) => Math.abs(r.y - it.y) <= tol);
      if (!row) rows.push((row = { y: it.y, parts: [] }));
      row.parts.push({ x: it.x, w: it.width, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.parts.sort((a, b) => a.x - b.x);
      let line = "";
      let end = -Infinity;
      for (const p of r.parts) {
        const gap = p.x - end;
        line += line ? (gap > 12 ? "  " : gap > 1 ? " " : "") : "";
        line += p.s;
        end = p.x + p.w;
      }
      lines.push(line);
    }
    lines.push("");
  }
  return lines;
}

export async function readInvoice(buffer: ArrayBuffer, kind: "pdf" | "excel" | "csv" | "text", filename: string): Promise<InvoiceResult> {
  let lines: string[];
  let items: InvoiceItem[] | null = null;

  if (kind === "pdf") {
    lines = await pdfLines(buffer);
  } else if (kind === "text") {
    lines = new TextDecoder().decode(buffer).split(/\r?\n/);
  } else {
    const grid = await readGrid(buffer, kind === "csv" ? "x.csv" : filename, true);
    items = itemsFromGrid(grid);
    lines = grid.map((r) => r.filter((c) => c.trim()).join("  "));
  }

  if (!items || !items.length) items = itemsFromLines(lines);

  const text = lines.join("\n");
  const invoiceNo = invoiceNoFrom(text);

  // One row per serial (first one wins), never the invoice number itself, capped.
  const seen = new Set<string>(invoiceNo ? [invoiceNo.toUpperCase()] : []);
  const unique = items
    .filter((i) => {
      if (seen.has(i.serial)) return false;
      seen.add(i.serial);
      return true;
    })
    .slice(0, MAX_INVOICE_ITEMS);

  const hasText = text.replace(/\s/g, "").length > 20;
  let warning: string | null = null;
  if (!hasText) {
    warning = "This file has no readable text (likely a scanned PDF or a photo). Type or paste the serial numbers below instead.";
  } else if (!unique.length) {
    warning = "No serial numbers were found. Paste them below, one per line.";
  } else if (unique.every((i) => i.confidence === "guess")) {
    warning = "No \"Serial No.\" labels were found, so these are guesses. Tick only the real serial numbers.";
  }

  return { items: unique, invoiceNo, invoiceDate: invoiceDateFrom(text), warning };
}
