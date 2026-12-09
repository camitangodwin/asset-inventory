"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { memberOrNull, type Member } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { HELD_STATUSES } from "@/lib/constants";
import { allocateHostnames } from "@/lib/hostnames";
import { audit, diff } from "@/lib/audit";
import {
  assetSchema,
  assignSchema,
  formToObject,
  returnSchema,
  toFieldErrors,
  type AssetInput,
  type FormState,
} from "@/lib/validation";

const NOT_ALLOWED: FormState = { message: "Your session expired or you don't have access. Sign in again." };
const today = () => new Date().toISOString().slice(0, 10);

function duplicateMessage(err: { code?: string; message: string }): Record<string, string> | null {
  if (err.code !== "23505") return null;
  if (err.message.includes("serial")) return { serial_number: "Another asset already has this serial number" };
  if (err.message.includes("tag")) return { asset_tag: "Another asset already has this asset tag" };
  return { form: "This asset already exists" };
}

/** Clears holder fields when the status doesn't need one; requires a holder when it does. */
function normalizeHolder(input: AssetInput): { data?: AssetInput; errors?: Record<string, string> } {
  if (HELD_STATUSES.includes(input.status)) {
    if (!input.assigned_to) return { errors: { assigned_to: "Pick who has this asset" } };
    return { data: { ...input, date_assigned: input.date_assigned ?? today() } };
  }
  return { data: { ...input, assigned_to: null, date_assigned: null } };
}

const ASSET_FIELDS = [
  "asset_tag",
  "computer_name",
  "serial_number",
  "model",
  "device_type",
  "status",
  "assigned_to",
  "date_assigned",
  "purchase_date",
  "warranty_end",
  "notes",
] as const;
const ASSET_COLS = ASSET_FIELDS.join(", ");

type AssetSnap = { serial_number: string; computer_name: string | null; asset_tag: string | null; model?: string };
const assetLabel = (a: AssetSnap) => [a.computer_name ?? a.asset_tag, `SN ${a.serial_number}`].filter(Boolean).join(" · ");

async function personName(id: string | null | undefined) {
  if (!id) return null;
  const { data } = await createAdminClient().from("people").select("full_name").eq("id", id).maybeSingle();
  return data?.full_name ?? null;
}

async function logEvent(
  member: Member,
  event: {
    asset_id: string;
    action: string;
    person_id?: string | null;
    from_status?: string | null;
    to_status?: string | null;
    note?: string | null;
  }
) {
  await createAdminClient()
    .from("asset_events")
    .insert({ ...event, actor_id: member.userId, actor_email: member.email });
}

export async function createAsset(_prev: FormState, fd: FormData): Promise<FormState> {
  const member = await memberOrNull();
  if (!member) return NOT_ALLOWED;

  const parsed = assetSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };
  const { data, errors } = normalizeHolder(parsed.data);
  if (errors) return { errors };

  const autoHostname = fd.get("auto_hostname") === "1";
  const db = createAdminClient();
  const { data: row, error } = await db
    .from("assets")
    .insert(autoHostname ? { ...data!, computer_name: null } : data!)
    .select("id")
    .single();
  if (error) {
    const dup = duplicateMessage(error);
    return dup ? { errors: dup } : { message: "Could not save the asset. Try again." };
  }

  // Reserve the hostname only after the insert worked, so failed saves don't burn numbers.
  let hostnameNote: string | null = null;
  if (autoHostname) {
    try {
      const [name] = await allocateHostnames(data!.device_type, 1);
      if (name) {
        await db.from("assets").update({ computer_name: name }).eq("id", row.id);
        hostnameNote = `Hostname ${name} auto-assigned`;
      }
    } catch {
      hostnameNote = "Saved, but the hostname could not be auto-assigned. Set it by editing the asset.";
    }
  }

  await logEvent(member, { asset_id: row.id, action: "created", to_status: data!.status, note: hostnameNote });
  const finalName = hostnameNote?.startsWith("Hostname ") ? hostnameNote.split(" ")[1] : data!.computer_name;
  await audit(member, {
    action: "asset.create",
    entityType: "asset",
    entityId: row.id,
    entityLabel: assetLabel({ ...data!, computer_name: finalName ?? null }),
    summary: `Added ${data!.device_type} ${data!.model}${finalName ? ` as ${finalName}` : ""}`,
    changes: diff(null, { ...data!, computer_name: finalName ?? null }, [...ASSET_FIELDS]),
  });
  if (data!.assigned_to) {
    await logEvent(member, {
      asset_id: row.id,
      action: data!.status === "loaned" ? "loaned" : "assigned",
      person_id: data!.assigned_to,
      to_status: data!.status,
    });
  }

  revalidatePath("/", "layout");
  redirect(`/assets/${row.id}`);
}

export async function updateAsset(_prev: FormState, fd: FormData): Promise<FormState> {
  const member = await memberOrNull();
  if (!member) return NOT_ALLOWED;

  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return { message: "Unknown asset." };
  const parsed = assetSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };
  const { data, errors } = normalizeHolder(parsed.data);
  if (errors) return { errors };

  const db = createAdminClient();
  const { data: before } = await db.from("assets").select(ASSET_COLS).eq("id", id.data).maybeSingle<AssetInput>();
  if (!before) return { message: "This asset no longer exists." };

  const { error } = await db.from("assets").update(data!).eq("id", id.data);
  if (error) {
    const dup = duplicateMessage(error);
    return dup ? { errors: dup } : { message: "Could not save the asset. Try again." };
  }

  const statusChanged = before.status !== data!.status;
  const holderChanged = before.assigned_to !== data!.assigned_to;
  if (holderChanged && data!.assigned_to) {
    await logEvent(member, {
      asset_id: id.data,
      action: data!.status === "loaned" ? "loaned" : "assigned",
      person_id: data!.assigned_to,
      from_status: before.status,
      to_status: data!.status,
    });
  } else if (holderChanged && !data!.assigned_to) {
    await logEvent(member, {
      asset_id: id.data,
      action: "returned",
      person_id: before.assigned_to,
      from_status: before.status,
      to_status: data!.status,
    });
  } else if (statusChanged) {
    await logEvent(member, { asset_id: id.data, action: "status_changed", from_status: before.status, to_status: data!.status });
  } else {
    await logEvent(member, { asset_id: id.data, action: "updated", to_status: data!.status });
  }
  const changes = diff(before, data!, [...ASSET_FIELDS]);
  await audit(member, {
    action: "asset.update",
    entityType: "asset",
    entityId: id.data,
    entityLabel: assetLabel(data!),
    summary: changes ? `Edited ${Object.keys(changes).join(", ").replaceAll("_", " ")}` : "Saved with no changes",
    changes,
  });

  revalidatePath("/", "layout");
  redirect(`/assets/${id.data}`);
}

export async function assignAsset(_prev: FormState, fd: FormData): Promise<FormState> {
  const member = await memberOrNull();
  if (!member) return NOT_ALLOWED;

  const parsed = assignSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };
  const { asset_id, person_id, kind, date, note } = parsed.data;

  const db = createAdminClient();
  const [{ data: asset }, { data: person }] = await Promise.all([
    db.from("assets").select("status, assigned_to, serial_number, computer_name, asset_tag").eq("id", asset_id).maybeSingle(),
    db.from("people").select("id, is_active, full_name").eq("id", person_id).maybeSingle(),
  ]);
  if (!asset) return { message: "This asset no longer exists." };
  if (!person || !person.is_active) return { errors: { person_id: "Pick an active person" } };
  if (asset.status === "retired") return { message: "Retired assets can't be assigned. Change the status first." };

  const { error } = await db
    .from("assets")
    .update({ status: kind, assigned_to: person_id, date_assigned: date ?? today() })
    .eq("id", asset_id);
  if (error) return { message: "Could not assign the asset. Try again." };

  if (asset.assigned_to && asset.assigned_to !== person_id) {
    await logEvent(member, { asset_id, action: "returned", person_id: asset.assigned_to, from_status: asset.status, to_status: kind, note: "Reassigned" });
  }
  await logEvent(member, { asset_id, action: kind, person_id, from_status: asset.status, to_status: kind, note });
  const previousHolder = asset.assigned_to && asset.assigned_to !== person_id ? await personName(asset.assigned_to) : null;
  await audit(member, {
    action: kind === "loaned" ? "asset.loan" : "asset.assign",
    entityType: "asset",
    entityId: asset_id,
    entityLabel: assetLabel(asset),
    summary: `${kind === "loaned" ? "Loaned" : "Assigned"} to ${person.full_name}${previousHolder ? ` (was with ${previousHolder})` : ""}`,
    changes: {
      status: [asset.status, kind],
      assigned_to: [asset.assigned_to, person_id],
      ...(note ? { note: [null, note] } : {}),
    },
  });

  revalidatePath("/", "layout");
  return { ok: true, message: kind === "loaned" ? "Asset loaned." : "Asset assigned." };
}

export async function returnAsset(_prev: FormState, fd: FormData): Promise<FormState> {
  const member = await memberOrNull();
  if (!member) return NOT_ALLOWED;

  const parsed = returnSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };
  const { asset_id, to_status, note } = parsed.data;

  const db = createAdminClient();
  const { data: asset } = await db
    .from("assets")
    .select("status, assigned_to, serial_number, computer_name, asset_tag")
    .eq("id", asset_id)
    .maybeSingle();
  if (!asset) return { message: "This asset no longer exists." };

  const { error } = await db
    .from("assets")
    .update({ status: to_status, assigned_to: null, date_assigned: null })
    .eq("id", asset_id);
  if (error) return { message: "Could not update the asset. Try again." };

  await logEvent(member, {
    asset_id,
    action: asset.assigned_to ? "returned" : "status_changed",
    person_id: asset.assigned_to,
    from_status: asset.status,
    to_status,
    note,
  });
  const holder = await personName(asset.assigned_to);
  await audit(member, {
    action: asset.assigned_to ? "asset.return" : "asset.status",
    entityType: "asset",
    entityId: asset_id,
    entityLabel: assetLabel(asset),
    summary: `${holder ? `Returned by ${holder}, ` : ""}status ${asset.status} → ${to_status}`.replace(/^./, (c) => c.toUpperCase()),
    changes: {
      status: [asset.status, to_status],
      ...(asset.assigned_to ? { assigned_to: [asset.assigned_to, null] } : {}),
      ...(note ? { note: [null, note] } : {}),
    },
  });

  revalidatePath("/", "layout");
  return { ok: true, message: "Asset updated." };
}

export async function deleteAsset(fd: FormData) {
  const member = await memberOrNull("admin");
  if (!member) throw new Error("Not allowed");
  const id = z.uuid().parse(fd.get("id"));
  const db = createAdminClient();
  // Keep a full copy in the audit log: the asset's own history is deleted with it.
  const { data: snap } = await db.from("assets").select(ASSET_COLS).eq("id", id).maybeSingle<AssetInput>();
  const { error } = await db.from("assets").delete().eq("id", id);
  if (!error && snap) {
    await audit(member, {
      action: "asset.delete",
      entityType: "asset",
      entityId: id,
      entityLabel: assetLabel(snap),
      summary: `Deleted ${snap.device_type} ${snap.model}`,
      changes: diff(snap, {}, [...ASSET_FIELDS]),
    });
  }
  revalidatePath("/", "layout");
  redirect("/assets");
}
