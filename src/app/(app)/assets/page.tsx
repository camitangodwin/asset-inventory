import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDepartments, getModels, findPeopleIds } from "@/lib/data";
import {
  applyAssetFilters,
  assetSelectFor,
  filtersToQuery,
  parseAssetFilters,
  type AssetRow,
} from "@/lib/asset-filters";
import { PAGE_SIZE } from "@/lib/constants";
import { AssetFilterBar } from "@/components/asset-filter-bar";
import { Card, LinkButton, PageHeader, StatusBadge, formatDate } from "@/components/ui";

export const metadata: Metadata = { title: "Assets" };

export default async function AssetsPage({ searchParams }: PageProps<"/assets">) {
  await requireMember();
  const sp = await searchParams;
  const filters = parseAssetFilters(sp);
  const page = Math.max(1, Math.min(10_000, Number(Array.isArray(sp.page) ? sp.page[0] : sp.page) || 1));

  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  let query = supabase.from("assets").select(assetSelectFor(filters), { count: "exact" });
  ({ qb: query } = await applyAssetFilters(query, filters, findPeopleIds));
  const [{ data, count, error }, models, departments] = await Promise.all([
    query.order("updated_at", { ascending: false }).range(from, from + PAGE_SIZE - 1),
    getModels(),
    getDepartments(),
  ]);

  const rows = (data ?? []) as unknown as AssetRow[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (extra: Record<string, string>) => filtersToQuery(filters, extra);

  return (
    <>
      <PageHeader
        title="Assets"
        subtitle={`${total.toLocaleString()} ${total === 1 ? "asset" : "assets"}${filters.q || filters.status || filters.device || filters.model || filters.department ? " match your filters" : ""}`}
        actions={
          <>
            <LinkButton href={`/api/export${qs({})}`} variant="secondary" prefetch={false}>
              Export to Excel
            </LinkButton>
            <LinkButton href="/assets/new">Add asset</LinkButton>
          </>
        }
      />

      <div className="mb-4 rounded-lg border border-border bg-surface p-2.5">
        <AssetFilterBar action="/assets" values={filters} models={models} departments={departments} />
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-[13px] [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
            <thead className="sticky top-0 bg-surface-2 text-left text-[11px] font-semibold tracking-wider text-muted uppercase">
              <tr>
                <th className="px-4 py-2.5 font-medium">Asset tag</th>
                <th className="px-4 py-2.5 font-medium">Computer name</th>
                <th className="px-4 py-2.5 font-medium">Model</th>
                <th className="px-4 py-2.5 font-medium">Serial #</th>
                <th className="px-4 py-2.5 font-medium">Device</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Assigned to</th>
                <th className="px-4 py-2.5 font-medium">Department</th>
                <th className="px-4 py-2.5 font-medium">Date assigned</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((a) => (
                <tr key={a.id} className="transition-colors duration-150 hover:bg-primary-soft/40">
                  <td className="px-4 py-2.5 font-mono text-[12px]">
                    <Link href={`/assets/${a.id}`} className="font-medium text-primary hover:underline">
                      {a.asset_tag ?? "(no tag)"}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[12px]">{a.computer_name ?? "—"}</td>
                  <td className="px-4 py-2.5">{a.model}</td>
                  <td className="px-4 py-2.5 font-mono text-[12px]">{a.serial_number}</td>
                  <td className="px-4 py-2.5">{a.device_type}</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={a.status} />
                  </td>
                  <td className="px-4 py-2.5">
                    {a.person ? (
                      <Link href={`/people/${a.person.id}`} className="hover:text-primary hover:underline">
                        {a.person.full_name}
                      </Link>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">{a.person?.department?.name ?? <span className="text-muted">—</span>}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(a.date_assigned)}</td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-muted">
                    {error ? "Could not load assets." : "No assets found."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      {pages > 1 ? (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
          <span className="text-muted">
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            {page > 1 ? (
              <LinkButton variant="secondary" href={`/assets${qs({ page: String(page - 1) })}`}>
                Previous
              </LinkButton>
            ) : null}
            {page < pages ? (
              <LinkButton variant="secondary" href={`/assets${qs({ page: String(page + 1) })}`}>
                Next
              </LinkButton>
            ) : null}
          </div>
        </nav>
      ) : null}
    </>
  );
}
