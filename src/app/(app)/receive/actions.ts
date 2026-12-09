"use server";

import { revalidatePath } from "next/cache";
import { memberOrNull } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { allocateHostnames } from "@/lib/hostnames";
import { audit } from "@/lib/audit";
import { readInvoice, type InvoiceItem } from "@/lib/invoice";
import { receiveSchema } from "@/lib/validation";

const MAX_BYTES = 10 * 1024 * 1024;
const NOT_ALLOWED = "Your session expired. Sign in again.";

export type ReviewItem = InvoiceItem & { exists: boolean };

export type ReadResult = {
  ok: boolean;
  message?: string;
  warning?: string | null;
  invoiceNo?: string | null;
  invoiceDate?: string | null;
  items?: ReviewItem[];
};

type Kind = "pdf" | "excel" | "csv" | "text";

/** Accepts only file types we can read, and checks the first bytes match the extension. */
async function readUpload(fd: FormData): Promise<{ error: string } | { buffer: ArrayBuffer; kind: Kind; name: string }> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file first." };
  if (file.size > MAX_BYTES) return { error: "File is larger than 10 MB." };
  const name = file.name.toLowerCase();
  const kind: Kind | null = name.endsWith(".pdf")
    ? "pdf"
    : name.endsWith(".xlsx") || name.endsWith(".xlsm")
      ? "excel"
      : name.endsWith(".csv")
        ? "csv"
        : name.endsWith(".txt")
          ? "text"
          : null;
  if (!kind) {
    return { error: "Use a PDF, Excel (.xlsx/.xlsm), CSV or .txt file. For a photo or scanned invoice, paste the serials instead." };
  }
  const buffer = await file.arrayBuffer();
  const head = new Uint8Array(buffer.slice(0, 5));
  if (kind === "pdf" && String.fromCharCode(...head) !== "%PDF-") return { error: "That file isn't a valid PDF." };
  if (kind === "excel" && (head[0] !== 0x50 || head[1] !== 0x4b)) return { error: "That file isn't a valid Excel workbook." };
  return { buffer, kind, name };
}

/** Which of these serials are already in the inventory (upper-cased, case-insensitive match). */
async function existingSerials(serials: string[]): Promise<Set<string>> {
  const db = createAdminClient();
  const found = new Set<string>();
  const variants = [...new Set(serials.flatMap((s) => [s, s.toUpperCase(), s.toLowerCase()]))];
  for (let i = 0; i < variants.length; i += 300) {
    const { data } = await db.from("assets").select("serial_number").in("serial_number", variants.slice(i, i + 300));
    (data ?? []).forEach((r) => found.add(String(r.serial_number).toUpperCase()));
  }
  return found;
}

export async function readInvoiceAction(fd: FormData): Promise<ReadResult> {
  const member = await memberOrNull();
  if (!member) return { ok: false, message: NOT_ALLOWED };

  const upload = await readUpload(fd);
  if ("error" in upload) return { ok: false, message: upload.error };

  let result;
  try {
    result = await readInvoice(upload.buffer, upload.kind, upload.name);
  } catch {
    return { ok: false, message: "Couldn't read that file. If it's password-protected or damaged, paste the serials instead." };
  }

  const existing = await existingSerials(result.items.map((i) => i.serial));
  return {
    ok: true,
    warning: result.warning,
    invoiceNo: result.invoiceNo,
    invoiceDate: result.invoiceDate,
    items: result.items.map((i) => ({ ...i, exists: existing.has(i.serial.toUpperCase()) })),
  };
}

/** For pasted serials: returns the ones already in the inventory. */
export async function checkSerialsAction(serials: unknown): Promise<string[]> {
  const member = await memberOrNull();
  if (!member || !Array.isArray(serials)) return [];
  const clean = serials.filter((s): s is string => typeof s === "string" && s.length > 0 && s.length <= 80).slice(0, 1000);
  return [...(await existingSerials(clean))];
}

export type ReceiveResult = {
  ok: boolean;
  message?: string;
  created?: { id: string; serial: string; model: string; device_type: string; hostname: string | null }[];
  skipped?: string[];
};

export async function receiveAssetsAction(input: unknown): Promise<ReceiveResult> {
  const member = await memberOrNull();
  if (!member) return { ok: false, message: NOT_ALLOWED };

  const parsed = receiveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the list and try again." };
  const { items, status, purchase_date, warranty_end, notes } = parsed.data;

  // Drop repeats inside the list and serials that are already in the inventory.
  const seen = new Set<string>();
  const unique = items.filter((i) => {
    const k = i.serial.toUpperCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const existing = await existingSerials(unique.map((i) => i.serial));
  const toCreate = unique.filter((i) => !existing.has(i.serial.toUpperCase()));
  const skipped = unique.filter((i) => existing.has(i.serial.toUpperCase())).map((i) => i.serial);
  if (!toCreate.length) return { ok: false, message: "All of these serial numbers are already in the inventory.", skipped };

  const db = createAdminClient();
  const { data: rows, error } = await db
    .from("assets")
    .insert(
      toCreate.map((i) => ({
        serial_number: i.serial,
        model: i.model,
        device_type: i.device_type,
        status,
        purchase_date,
        warranty_end,
        notes,
      }))
    )
    .select("id, serial_number, model, device_type");
  if (error || !rows) {
    return {
      ok: false,
      message: error?.code === "23505" ? "Someone just added one of these serials. Read the invoice again." : "Could not save. Try again.",
    };
  }

  // Hostnames are reserved only after the insert worked, per device type, in list order.
  const idBySerial = new Map(rows.map((r) => [String(r.serial_number).toUpperCase(), r.id as string]));
  const autoByType = new Map<string, string[]>();
  for (const i of toCreate) {
    const id = idBySerial.get(i.serial.toUpperCase());
    if (i.auto_hostname && id) autoByType.set(i.device_type, [...(autoByType.get(i.device_type) ?? []), id]);
  }
  const hostnames = new Map<string, string>();
  let hostnameError = false;
  for (const [type, ids] of autoByType) {
    try {
      const names = await allocateHostnames(type, ids.length);
      ids.forEach((id, n) => {
        if (names[n]) hostnames.set(id, names[n]);
      });
    } catch {
      hostnameError = true;
    }
  }
  const updates = [...hostnames];
  for (let i = 0; i < updates.length; i += 10) {
    await Promise.all(updates.slice(i, i + 10).map(([id, name]) => db.from("assets").update({ computer_name: name }).eq("id", id)));
  }

  await db.from("asset_events").insert(
    rows.map((r) => ({
      asset_id: r.id,
      action: "created",
      to_status: status,
      note: ["Received from invoice", notes, hostnames.get(r.id) ? `hostname ${hostnames.get(r.id)}` : null]
        .filter(Boolean)
        .join(" · ")
        .slice(0, 1000),
      actor_id: member.userId,
      actor_email: member.email,
    }))
  );

  await audit(member, {
    action: "asset.receive",
    entityType: "asset",
    entityLabel: notes?.slice(0, 200) ?? null,
    summary: `Received ${rows.length} asset${rows.length === 1 ? "" : "s"} from invoice${skipped.length ? ` (${skipped.length} already in inventory, skipped)` : ""}`,
    changes: {
      status,
      purchase_date,
      warranty_end,
      assets: rows.map((r) => ({ id: r.id, serial: r.serial_number, model: r.model, hostname: hostnames.get(r.id) ?? null })),
      ...(skipped.length ? { skipped } : {}),
    },
  });

  revalidatePath("/", "layout");
  return {
    ok: true,
    message: hostnameError ? "Assets saved, but some hostnames could not be assigned. Check the hostname rules in Settings." : undefined,
    created: rows.map((r) => ({
      id: r.id,
      serial: r.serial_number,
      model: r.model,
      device_type: r.device_type,
      hostname: hostnames.get(r.id) ?? null,
    })),
    skipped,
  };
}
