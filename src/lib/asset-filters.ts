import "server-only";
import { DEVICE_TYPES, STATUSES, requestTime, type Status } from "@/lib/constants";
import { AGE_BUCKETS, WARRANTY_STATES, ageRange, warrantyRange, type AgeKey, type WarrantyKey } from "@/lib/asset-age";

export type AssetFilters = {
  q: string;
  status: Status | "";
  device: string;
  model: string;
  department: string;
  age: AgeKey | "";
  warranty: WarrantyKey | "";
};

type SP = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads filters from the URL and drops anything unexpected. */
export function parseAssetFilters(sp: SP): AssetFilters {
  const status = first(sp.status);
  const device = first(sp.device);
  const department = first(sp.department);
  const age = first(sp.age);
  const warranty = first(sp.warranty);
  return {
    q: first(sp.q).trim().slice(0, 100),
    status: (STATUSES as readonly string[]).includes(status) ? (status as Status) : "",
    device: (DEVICE_TYPES as readonly string[]).includes(device) ? device : "",
    model: first(sp.model).trim().slice(0, 120),
    department: department === "none" || UUID.test(department) ? department : "",
    age: AGE_BUCKETS.some((b) => b.key === age) ? (age as AgeKey) : "",
    warranty: WARRANTY_STATES.some((w) => w.key === warranty) ? (warranty as WarrantyKey) : "",
  };
}

export function hasAssetFilters(f: AssetFilters) {
  return Boolean(f.q || f.status || f.device || f.model || f.department || f.age || f.warranty);
}

/** Removes characters that have meaning inside a PostgREST or()/ilike filter. */
export function safeSearchTerm(q: string) {
  return q.replace(/[,()*\\%_"':]/g, " ").replace(/\s+/g, " ").trim();
}

export function filtersToQuery(f: Partial<AssetFilters>, extra: Record<string, string> = {}) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, ...extra })) if (v) params.set(k, String(v));
  const s = params.toString();
  return s ? `?${s}` : "";
}

export const ASSET_SELECT =
  "id, asset_tag, computer_name, serial_number, model, device_type, status, assigned_to, date_assigned, purchase_date, warranty_end, notes, created_at, updated_at, person:people!assets_assigned_to_fkey(id, full_name, email, department_id, department:departments(id, name))";

export type AssetRow = {
  id: string;
  asset_tag: string | null;
  computer_name: string | null;
  serial_number: string;
  model: string;
  device_type: string;
  status: Status;
  assigned_to: string | null;
  date_assigned: string | null;
  purchase_date: string | null;
  warranty_end: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  person: {
    id: string;
    full_name: string;
    email: string | null;
    department_id: string | null;
    department: { id: string; name: string } | null;
  } | null;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Applies filters to an assets query. Search also matches the holder's name: we look up
 * matching people first and include their ids.
 * Returns { qb } (not the builder itself): Supabase builders are thenables, so returning one
 * from an async function would run the query instead of handing back the builder.
 */
export async function applyAssetFilters(query: any, f: AssetFilters, findPeopleIds: (term: string) => Promise<string[]>) {
  let qb = query;
  if (f.status) qb = qb.eq("status", f.status);
  if (f.device) qb = qb.eq("device_type", f.device);
  if (f.model) qb = qb.eq("model", f.model);
  if (f.department === "none") qb = qb.is("assigned_to", null);
  else if (f.department) qb = qb.eq("person.department_id", f.department);

  const now = requestTime();
  if (f.age) {
    const r = ageRange(f.age, now);
    if (r.missing) qb = qb.is("purchase_date", null);
    if (r.after) qb = qb.gt("purchase_date", r.after);
    if (r.onOrBefore) qb = qb.lte("purchase_date", r.onOrBefore);
  }
  if (f.warranty) {
    const r = warrantyRange(f.warranty, now);
    if (r.missing) qb = qb.is("warranty_end", null);
    if (r.before) qb = qb.lt("warranty_end", r.before);
    if (r.from) qb = qb.gte("warranty_end", r.from);
    if (r.to) qb = qb.lte("warranty_end", r.to);
    if (r.after) qb = qb.gt("warranty_end", r.after);
  }

  const term = safeSearchTerm(f.q);
  if (term) {
    const ids = await findPeopleIds(term);
    const parts = [
      `asset_tag.ilike.%${term}%`,
      `serial_number.ilike.%${term}%`,
      `computer_name.ilike.%${term}%`,
      `model.ilike.%${term}%`,
    ];
    if (ids.length) parts.push(`assigned_to.in.(${ids.slice(0, 200).join(",")})`);
    qb = qb.or(parts.join(","));
  }
  return { qb };
}

/** Select string that turns the person join into an inner join when filtering by department. */
export function assetSelectFor(f: AssetFilters, base = ASSET_SELECT) {
  if (f.department && f.department !== "none") {
    return base.replace("person:people!assets_assigned_to_fkey(", "person:people!assets_assigned_to_fkey!inner(");
  }
  return base;
}
