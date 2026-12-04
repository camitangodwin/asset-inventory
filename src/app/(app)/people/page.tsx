import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDepartments } from "@/lib/data";
import { safeSearchTerm } from "@/lib/asset-filters";
import { PAGE_SIZE } from "@/lib/constants";
import { Card, LinkButton, PageHeader, cn, inputClass, inputBase } from "@/components/ui";

export const metadata: Metadata = { title: "People" };

type Row = {
  id: string;
  full_name: string;
  email: string | null;
  employee_no: string | null;
  is_active: boolean;
  department: { name: string } | null;
  assets: { count: number }[];
};

const UUID = /^[0-9a-f-]{36}$/i;

export default async function PeoplePage({ searchParams }: PageProps<"/people">) {
  await requireMember();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = safeSearchTerm(one(sp.q).slice(0, 100));
  const dept = UUID.test(one(sp.department)) ? one(sp.department) : "";
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("people")
    .select("id, full_name, email, employee_no, is_active, department:departments(name), assets:assets!assets_assigned_to_fkey(count)", { count: "exact" });
  if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,employee_no.ilike.%${q}%`);
  if (dept) query = query.eq("department_id", dept);

  const from = (page - 1) * PAGE_SIZE;
  const [{ data, count }, departments] = await Promise.all([
    query.order("full_name").range(from, from + PAGE_SIZE - 1),
    getDepartments(),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (dept) params.set("department", dept);
    params.set("page", String(p));
    return `/people?${params}`;
  };

  return (
    <>
      <PageHeader title="People" subtitle={`${total.toLocaleString()} people`} actions={<LinkButton href="/people/new">Add person</LinkButton>} />

      <form action="/people" method="get" className="mb-4 flex flex-wrap gap-2">
        <input type="search" name="q" defaultValue={q} placeholder="Search name, email, employee no." className={cn(inputClass, "py-1.5 sm:w-72")} aria-label="Search people" />
        <select name="department" defaultValue={dept} className={cn(inputBase, "py-1.5")} aria-label="Department">
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm hover:bg-surface-2">
          Search
        </button>
      </form>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px] [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
            <thead className="bg-surface-2 text-left text-[11px] font-semibold tracking-wider text-muted uppercase">
              <tr>
                <th className="px-4 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 font-medium">Department</th>
                <th className="px-4 py-2.5 font-medium">Email</th>
                <th className="px-4 py-2.5 font-medium">Employee no.</th>
                <th className="px-4 py-2.5 text-right font-medium">Assets held</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((p) => (
                <tr key={p.id} className="transition-colors duration-150 hover:bg-primary-soft/40">
                  <td className="px-4 py-2.5">
                    <Link href={`/people/${p.id}`} className="font-medium text-primary hover:underline">
                      {p.full_name}
                    </Link>
                    {!p.is_active ? <span className="ml-2 text-xs text-muted">(inactive)</span> : null}
                  </td>
                  <td className="px-4 py-2.5">{p.department?.name ?? "—"}</td>
                  <td className="px-4 py-2.5 text-muted">{p.email ?? "—"}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{p.employee_no ?? "—"}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{p.assets?.[0]?.count ?? 0}</td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-muted">
                    No people found.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      {pages > 1 ? (
        <nav className="mt-4 flex items-center justify-between text-sm">
          <span className="text-muted">
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            {page > 1 ? <LinkButton variant="secondary" href={link(page - 1)}>Previous</LinkButton> : null}
            {page < pages ? <LinkButton variant="secondary" href={link(page + 1)}>Next</LinkButton> : null}
          </div>
        </nav>
      ) : null}
    </>
  );
}
