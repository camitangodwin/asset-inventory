import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Option = { id: string; name: string };
export type PersonOption = { id: string; full_name: string; department: string | null };

export async function getDepartments(): Promise<Option[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("departments").select("id, name").order("name");
  return data ?? [];
}

export async function getPeopleOptions(): Promise<PersonOption[]> {
  const supabase = await createClient();
  const rows = await fetchAll<{ id: string; full_name: string; department: { name: string } | null }>((from, to) =>
    supabase
      .from("people")
      .select("id, full_name, department:departments(name)")
      .eq("is_active", true)
      .order("full_name")
      .range(from, to)
  );
  return rows.map((r) => ({ id: r.id, full_name: r.full_name, department: r.department?.name ?? null }));
}

export async function getModels(): Promise<string[]> {
  const supabase = await createClient();
  // Fast path: one DISTINCT query in the database (added by the hostname_rules migration).
  const { data, error } = await supabase.rpc("asset_models");
  if (!error && Array.isArray(data)) {
    return (data as unknown[])
      .map((v) => (typeof v === "string" ? v : (v as { asset_models?: string })?.asset_models))
      .filter((v): v is string => !!v);
  }
  const rows = await fetchAll<{ model: string }>((from, to) =>
    supabase.from("assets").select("model").order("model").range(from, to)
  );
  return [...new Set(rows.map((r) => r.model))];
}

export async function findPeopleIds(term: string): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("people").select("id").ilike("full_name", `%${term}%`).limit(200);
  return (data ?? []).map((r) => r.id);
}

/** Supabase returns at most 1000 rows per request; this pages through everything. */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
  pageSize = 1000
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}
