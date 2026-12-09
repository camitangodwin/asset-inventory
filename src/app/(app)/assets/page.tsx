import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDepartments, getModels, findPeopleIds } from "@/lib/data";
import {
  applyAssetFilters,
  assetSelectFor,
  filtersToQuery,
  hasAssetFilters,
  parseAssetFilters,
  type AssetRow,
} from "@/lib/asset-filters";
import { PAGE_SIZE, requestTime } from "@/lib/constants";
import { WARRANTY_STATES, formatAge, warrantyState } from "@/lib/asset-age";
import { AssetFilterBar } from "@/components/asset-filter-bar";
import { Card, LinkButton, PageHeader, StatusBadge, cn, formatDate } from "@/components/ui";

const SORTS = {
  recent: { label: "Recently updated", column: "updated_at", ascending: false },
  oldest: { label: "Oldest first", column: "purchase_date", ascending: true },
  newest: { label: "Newest first", column: "purchase_date", ascending: false },
  warranty: { label: "Warranty ending first", column: "warranty_end", ascending: true },
} as const;
type SortKey = keyof typeof SORTS;

const WARRANTY_TEXT: Record<string, string> = {
  active: "text-success",
  expiring: "text-accent font-semibold",
  expired: "text-danger",
  none: "text-muted",
};

export const metadata: Metadata = { title: "Assets" };

export default async function AssetsPage({ searchParams }: PageProps<"/assets">) {
  await requireMember();
  const sp = await searchParams;
  const filters = parseAssetFilters(sp);
  const sortParam = Array.isArray(sp.sort) ? sp.sort[0] : sp.sort;
  const sort: SortKey = sortParam && sortParam in SORTS ? (sortParam as SortKey) : "recent";
  const page = Math.max(1, Math.min(10_000, Number(Array.isArray(sp.page) ? sp.page[0] : sp.page) || 1));

  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  let query = supabase.from("assets").select(assetSelectFor(filters), { count: "exact" });
  ({ qb: query } = await applyAssetFilters(query, filters, findPeopleIds));
  const [{ data, count, error }, models, departments] = await Promise.all([
    query
      .order(SORTS[sort].column, { ascending: SORTS[sort].ascending, nullsFirst: false })
      .order("id")
      .range(from, from + PAGE_SIZE - 1),
    getModels(),
    getDepartments(),
  ]);

  const rows = (data ?? []) as unknown as AssetRow[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const sortExtra: Record<string, string> = sort === "recent" ? {} : { sort };
  const qs = (extra: Record<string, string>) => filtersToQuery(filters, { ...sortExtra, ...extra });
  const now = requestTime();
  const sortLink = (key: SortKey, label: string) => (
    <Link
      href={`/assets${filtersToQuery(filters, sort === key ? {} : { sort: key })}`}
      className={cn("hover:text-primary", sort === key && "text-primary")}
      title={sort === key ? "Clear sort" : `Sort: ${SORTS[key].label}`}
    >
      {label}
      {sort === key ? " ↑" : ""}
    </Link>
  );

  return (
    <>
      <PageHeader
        title="Assets"
        subtitle={`${total.toLocaleString()} ${total === 1 ? "asset" : "assets"}${hasAssetFilters(filters) ? " match your filters" : ""}`}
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
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border pt-2 text-[12px]">
          <span className="text-muted">Sort:</span>
          {(Object.keys(SORTS) as SortKey[]).map((k) => (
            <Link
              key={k}
              href={`/assets${filtersToQuery(filters, k === "recent" ? {} : { sort: k })}`}
              aria-current={sort === k ? "true" : undefined}
              className={cn(
                "rounded-full border px-2.5 py-0.5 transition-colors duration-150",
                sort === k ? "border-primary bg-primary-soft text-primary" : "border-border text-muted hover:border-border-strong hover:text-text"
              )}
            >
              {SORTS[k].label}
            </Link>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1150px] text-[13px] [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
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
                <th className="px-4 py-2.5 font-medium">{sortLink("oldest", "Purchased")}</th>
                <th className="px-4 py-2.5 font-medium">Age</th>
                <th className="px-4 py-2.5 font-medium">{sortLink("warranty", "Warranty ends")}</th>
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
                  <td className="px-4 py-2.5">{formatDate(a.purchase_date)}</td>
                  <td className="px-4 py-2.5 font-mono text-[12px] tabular-nums">{formatAge(a.purchase_date, now) ?? <span className="text-muted">—</span>}</td>
                  <td className="px-4 py-2.5">
                    {a.warranty_end ? (
                      <span className={WARRANTY_TEXT[warrantyState(a.warranty_end, now)]} title={WARRANTY_STATES.find((w) => w.key === warrantyState(a.warranty_end, now))?.label}>
                        {formatDate(a.warranty_end)}
                        {warrantyState(a.warranty_end, now) === "expired" ? " · Expired" : warrantyState(a.warranty_end, now) === "expiring" ? " · Soon" : ""}
                      </span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-12 text-center text-muted">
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
