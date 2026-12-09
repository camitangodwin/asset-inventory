"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { memberOrNull } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/data";
import { parseSpreadsheet, type ParsedRow } from "@/lib/spreadsheet";

const MAX_BYTES = 5 * 1024 * 1024;
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const XLSM_MIME = "application/vnd.ms-excel.sheet.macroEnabled.12";
const CSV_MIMES = ["text/csv", "application/vnd.ms-excel", "text/plain", ""];

export type ImportResult = {
  ok: boolean;
  message?: string;
  committed?: boolean;
  summary?: { total: number; newAssets: number; updates: number; newPeople: number; newDepartments: number };
  errors?: { line: number; message: string }[];
  preview?: ParsedRow[];
};

async function readFile(fd: FormData) {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file first." };
  if (file.size > MAX_BYTES) return { error: "File is larger than 5 MB." };
  const name = file.name.toLowerCase();
  const isXlsx =
    (name.endsWith(".xlsx") && (file.type === XLSX_MIME || file.type === "")) ||
    (name.endsWith(".xlsm") && (file.type === XLSM_MIME || file.type === ""));
  const isCsv = name.endsWith(".csv") && CSV_MIMES.includes(file.type);
  if (!isXlsx && !isCsv) return { error: "Only .xlsx, .xlsm or .csv files are allowed." };
  const buffer = await file.arrayBuffer();
  // .xlsx files are zip archives: check the "PK" signature so a renamed file is rejected.
  if (isXlsx) {
    const sig = new Uint8Array(buffer.slice(0, 2));
    if (sig[0] !== 0x50 || sig[1] !== 0x4b) return { error: "That file isn't a valid Excel workbook." };
  }
  return { buffer, name };
}

export async function importAssets(fd: FormData): Promise<ImportResult> {
  const member = await memberOrNull("admin");
  if (!member) return { ok: false, message: "Only admins can import." };
  const commit = fd.get("mode") === "commit";

  const file = await readFile(fd);
  if ("error" in file) return { ok: false, message: file.error };

  let parsed;
  try {
    parsed = await parseSpreadsheet(file.buffer!, file.name!);
  } catch {
    return { ok: false, message: "Couldn't read that file. Save it as .xlsx or .csv and try again." };
  }
  if (parsed.missingColumns.length) {
    return { ok: false, message: `Missing column(s): ${parsed.missingColumns.join(", ")}. Download the template to see the expected headers.` };
  }

  const db = createAdminClient();
  const [departments, people, assets] = await Promise.all([
    fetchAll<{ id: string; name: string }>((f, t) => db.from("departments").select("id, name").range(f, t)),
    fetchAll<{ id: string; full_name: string }>((f, t) => db.from("people").select("id, full_name").range(f, t)),
    fetchAll<{ id: string; serial_number: string; status: string; assigned_to: string | null }>((f, t) =>
      db.from("assets").select("id, serial_number, status, assigned_to").range(f, t)
    ),
  ]);
  const deptByName = new Map(departments.map((d) => [d.name.toLowerCase(), d.id]));
  const personByName = new Map(people.map((p) => [p.full_name.toLowerCase(), p.id]));
  const assetBySerial = new Map(assets.map((a) => [a.serial_number.toLowerCase(), a]));

  const newDeptNames = [...new Set(parsed.rows.map((r) => r.department).filter((d): d is string => !!d && !deptByName.has(d.toLowerCase())))];
  const newPeople = new Map<string, string | null>(); // name -> department name
  for (const r of parsed.rows) {
    if (r.name && !personByName.has(r.name.toLowerCase()) && !newPeople.has(r.name.toLowerCase())) newPeople.set(r.name.toLowerCase(), r.department);
  }
  const updates = parsed.rows.filter((r) => assetBySerial.has(r.serial_number.toLowerCase())).length;
  const summary = {
    total: parsed.rows.length,
    newAssets: parsed.rows.length - updates,
    updates,
    newPeople: newPeople.size,
    newDepartments: newDeptNames.length,
  };

  if (!commit) {
    return { ok: true, summary, errors: parsed.errors.slice(0, 200), preview: parsed.rows.slice(0, 15) };
  }

  // 1. Departments
  if (newDeptNames.length) {
    const { data, error } = await db.from("departments").insert(newDeptNames.map((name) => ({ name }))).select("id, name");
    if (error) return { ok: false, message: "Could not create departments." };
    for (const d of data) deptByName.set(d.name.toLowerCase(), d.id);
  }

  // 2. People (keep the spelling from the first row that mentions them)
  if (newPeople.size) {
    const toInsert = [...newPeople.keys()].map((key) => {
      const row = parsed.rows.find((r) => r.name?.toLowerCase() === key)!;
      return { full_name: row.name!, department_id: row.department ? deptByName.get(row.department.toLowerCase()) ?? null : null };
    });
    for (let i = 0; i < toInsert.length; i += 500) {
      const { data, error } = await db.from("people").insert(toInsert.slice(i, i + 500)).select("id, full_name");
      if (error) return { ok: false, message: "Could not create people." };
      for (const p of data) personByName.set(p.full_name.toLowerCase(), p.id);
    }
  }

  // 3. Assets: update by serial, insert the rest
  const records = parsed.rows.map((r) => ({
    asset_tag: r.asset_tag,
    computer_name: r.computer_name,
    serial_number: r.serial_number,
    model: r.model,
    device_type: r.device_type,
    status: r.status,
    assigned_to: r.name ? personByName.get(r.name.toLowerCase()) ?? null : null,
    date_assigned: r.date_assigned ?? (r.name ? new Date().toISOString().slice(0, 10) : null),
    purchase_date: r.purchase_date,
    warranty_end: r.warranty_end,
    notes: r.notes,
  }));

  const failed: { line: number; message: string }[] = [];
  const events: Record<string, unknown>[] = [];
  const toInsert: { rec: (typeof records)[number]; line: number }[] = [];

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const existing = assetBySerial.get(rec.serial_number.toLowerCase());
    if (existing) {
      const { error } = await db.from("assets").update(rec).eq("id", existing.id);
      if (error) failed.push({ line: parsed.rows[i].line, message: error.code === "23505" ? `Asset tag ${rec.asset_tag} is already used` : "Update failed" });
      else
        events.push({ asset_id: existing.id, action: "imported", person_id: rec.assigned_to, from_status: existing.status, to_status: rec.status, note: "Updated from import" });
    } else {
      toInsert.push({ rec, line: parsed.rows[i].line });
    }
  }

  for (let i = 0; i < toInsert.length; i += 500) {
    const chunk = toInsert.slice(i, i + 500);
    const { data, error } = await db.from("assets").insert(chunk.map((c) => c.rec)).select("id, status, assigned_to");
    if (error) {
      // Fall back to one-by-one so a single bad row doesn't block the rest.
      for (const c of chunk) {
        const { data: one, error: e1 } = await db.from("assets").insert(c.rec).select("id, status, assigned_to").single();
        if (e1) failed.push({ line: c.line, message: e1.code === "23505" ? `Asset tag ${c.rec.asset_tag} is already used` : "Insert failed" });
        else events.push({ asset_id: one.id, action: "imported", person_id: one.assigned_to, to_status: one.status, note: "Imported" });
      }
    } else {
      for (const a of data) events.push({ asset_id: a.id, action: "imported", person_id: a.assigned_to, to_status: a.status, note: "Imported" });
    }
  }

  for (let i = 0; i < events.length; i += 1000) {
    await db.from("asset_events").insert(events.slice(i, i + 1000).map((e) => ({ ...e, actor_id: member.userId, actor_email: member.email })));
  }

  const done = parsed.rows.length - failed.length;
  await audit(member, {
    action: "asset.import",
    entityType: "asset",
    entityLabel: file.name!.slice(0, 200),
    summary: `Imported ${file.name}: ${done} of ${parsed.rows.length} rows (${summary.newAssets} new, ${summary.updates} updated, ${summary.newPeople} new people)`,
    changes: { ...summary, failed: failed.length },
  });

  revalidatePath("/", "layout");
  return {
    ok: true,
    committed: true,
    summary,
    message: `Imported ${done} of ${parsed.rows.length} rows.`,
    errors: [...parsed.errors, ...failed].slice(0, 200),
  };
}
