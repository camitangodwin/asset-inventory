import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

export type AuditEntity = "asset" | "person" | "department" | "member" | "hostname_rule" | "auth" | "account";

export type AuditEntry = {
  action: string; // e.g. "asset.update"
  entityType: AuditEntity;
  entityId?: string | null;
  entityLabel?: string | null;
  summary: string;
  changes?: Record<string, unknown> | null;
};

type Actor = { userId: string; email: string } | null;

/** Client IP as Vercel reports it (first hop only). */
async function clientIp(): Promise<string | null> {
  try {
    const h = await headers();
    const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0];
    return ip?.trim().slice(0, 64) || null;
  } catch {
    return null;
  }
}

/**
 * Writes one or more audit rows. Never throws: a logging hiccup must not undo the user's change.
 * Call it only after the server has verified the user.
 */
export async function audit(actor: Actor, entries: AuditEntry | AuditEntry[]) {
  const list = Array.isArray(entries) ? entries : [entries];
  if (!list.length) return;
  const ip = await clientIp();
  const rows = list.map((e) => ({
    actor_id: actor?.userId ?? null,
    actor_email: actor?.email ?? null,
    action: e.action,
    entity_type: e.entityType,
    entity_id: e.entityId ?? null,
    entity_label: e.entityLabel?.slice(0, 200) ?? null,
    summary: e.summary.slice(0, 500),
    changes: e.changes ?? null,
    ip,
  }));
  try {
    const db = createAdminClient();
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from("audit_logs").insert(rows.slice(i, i + 500));
      if (error) console.error("audit log insert failed", error.code);
    }
  } catch {
    console.error("audit log insert failed");
  }
}

/** Field-by-field differences as { field: [before, after] }. Returns null when nothing changed. */
export function diff<T extends Record<string, unknown>>(before: Partial<T> | null, after: Partial<T>, fields: (keyof T)[]) {
  const out: Record<string, [unknown, unknown]> = {};
  for (const f of fields) {
    const a = before?.[f] ?? null;
    const b = after[f] ?? null;
    if (a !== b) out[f as string] = [a, b];
  }
  return Object.keys(out).length ? out : null;
}
