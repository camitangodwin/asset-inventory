import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fetchAll, findPeopleIds, getDepartments, getModels } from "@/lib/data";
import { applyAssetFilters, assetSelectFor, filtersToQuery, parseAssetFilters } from "@/lib/asset-filters";
import { STATUSES, STATUS_COLOR, STATUS_LABEL, requestTime, type Status } from "@/lib/constants";
import { AGE_BUCKETS, WARRANTY_STATES, ageBucket, warrantyState, type AgeKey, type WarrantyKey } from "@/lib/asset-age";
import { AssetFilterBar } from "@/components/asset-filter-bar";
import { Card, CardTitle, PageHeader } from "@/components/ui";
import { ModelStatusChart, StatusDonut, DepartmentBars } from "./dashboard-charts";

export const metadata: Metadata = { title: "Dashboard" };

type Row = {
  status: Status;
  model: string;
  warranty_end: string | null;
  purchase_date: string | null;
  person: { department: { name: string } | null } | null;
};

const DASH_SELECT =
  "status, model, warranty_end, purchase_date, person:people!assets_assigned_to_fkey(department_id, department:departments(name))";

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  await requireMember();
  const sp = await searchParams;
  // Laptops by default, like the team's existing "Laptop Count" chart.
  const filters = parseAssetFilters({ device: "Laptop", ...sp });
  if (sp.device === "") filters.device = "";

  const supabase = await createClient();
  const [rows, models, departments] = await Promise.all([
    fetchAll<Row>(async (from, to) => {
      const { qb: q } = await applyAssetFilters(supabase.from("assets").select(assetSelectFor(filters, DASH_SELECT)), filters, findPeopleIds);
      return q.order("model").range(from, to);
    }),
    getModels(),
    getDepartments(),
  ]);

  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
  const byModel = new Map<string, Record<Status, number>>();
  const byDept = new Map<string, number>();
  const now = requestTime();
  const byAge = Object.fromEntries(AGE_BUCKETS.map((b) => [b.key, 0])) as Record<AgeKey, number>;
  const byWarranty = Object.fromEntries(WARRANTY_STATES.map((w) => [w.key, 0])) as Record<WarrantyKey, number>;

  for (const r of rows) {
    byStatus[r.status]++;
    const m = byModel.get(r.model) ?? (Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>);
    m[r.status]++;
    byModel.set(r.model, m);
    if (r.status === "assigned" || r.status === "loaned") {
      const d = r.person?.department?.name ?? "No department";
      byDept.set(d, (byDept.get(d) ?? 0) + 1);
    }
    byAge[ageBucket(r.purchase_date, now)]++;
    byWarranty[warrantyState(r.warranty_end, now)]++;
  }

  const modelData = [...byModel.entries()]
    .map(([model, counts]) => ({ model, ...counts, total: STATUSES.reduce((n, s) => n + counts[s], 0) }))
    .sort((a, b) => a.model.localeCompare(b.model, undefined, { numeric: true }));
  const usedStatuses = STATUSES.filter((s) => byStatus[s] > 0);
  const deptData = [...byDept.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

  const pct = (n: number) => (rows.length ? `${Math.round((n / rows.length) * 100)}%` : "0%");
  const tile = (label: string, value: number, href: string, color: string, sub?: string) => (
    <Link
      href={href}
      className="group relative overflow-hidden rounded-lg border border-border bg-surface px-4 pt-4 pb-3.5 transition-colors duration-150 hover:border-primary/60"
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: color }} />
      <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">{label}</p>
      <p className="mt-1.5 font-mono text-[28px] leading-none font-semibold text-text tabular-nums group-hover:text-primary">
        {value.toLocaleString()}
      </p>
      {sub ? <p className="mt-2 text-[12px] text-muted">{sub}</p> : null}
    </Link>
  );
  const warrantySoon = byWarranty.expiring;
  const dashLink = (extra: Record<string, string>) => `/${filtersToQuery(filters, extra)}`;
  const assetsLink = (extra: Record<string, string>) => `/assets${filtersToQuery({ ...filters, status: "" }, extra)}`;
  const title = filters.device ? `${filters.device} overview` : "All assets overview";

  return (
    <>
      <PageHeader title="Dashboard" subtitle={title} />
      <div className="mb-5 rounded-lg border border-border bg-surface p-2.5">
        <AssetFilterBar action="/" values={filters} models={models} departments={departments} showSearch={false} />
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {tile("Total", rows.length, assetsLink({}), "var(--primary)", `${modelData.length} models`)}
        {tile("Assigned", byStatus.assigned, assetsLink({ status: "assigned" }), STATUS_COLOR.assigned, `${pct(byStatus.assigned)} of total`)}
        {tile("IT Spare", byStatus.it_spare, assetsLink({ status: "it_spare" }), STATUS_COLOR.it_spare, `${pct(byStatus.it_spare)} of total`)}
        {tile("Loaned", byStatus.loaned, assetsLink({ status: "loaned" }), STATUS_COLOR.loaned, `${pct(byStatus.loaned)} of total`)}
        {tile("Vanilla", byStatus.vanilla, assetsLink({ status: "vanilla" }), STATUS_COLOR.vanilla, "Ready to deploy")}
        <Link
          href={assetsLink({ warranty: "expiring", sort: "warranty" })}
          className={`group relative overflow-hidden rounded-lg border px-4 pt-4 pb-3.5 transition-colors duration-150 hover:border-primary/60 ${warrantySoon ? "border-accent/50 bg-accent-soft" : "border-border bg-surface"}`}
        >
          <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-accent" />
          <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">Warranty ≤ 90 days</p>
          <p className={`mt-1.5 font-mono text-[28px] leading-none font-semibold tabular-nums ${warrantySoon ? "text-accent" : "text-text"}`}>{warrantySoon}</p>
          <p className="mt-2 text-[12px] text-muted">{warrantySoon ? "Plan renewals" : "Nothing expiring"}</p>
        </Link>
      </div>

      {rows.length === 0 ? (
        <Card className="p-12 text-center text-muted">No assets match these filters.</Card>
      ) : (
        <>
          <Card className="mb-5 p-4">
            <CardTitle title="Count by model" hint="Stacked by status" />
            <ModelStatusChart data={modelData} statuses={usedStatuses} />
          </Card>

          <div className="mb-5 grid gap-5 lg:grid-cols-2">
            <Card className="p-4">
              <CardTitle title="By status" hint="Share of the current filter" />
              <StatusDonut data={usedStatuses.map((s) => ({ status: s, label: STATUS_LABEL[s], value: byStatus[s] }))} />
            </Card>
            <Card className="p-4">
              <CardTitle title="Assigned by department" hint="Assigned and loaned units" />
              <DepartmentBars data={deptData} />
            </Card>
          </div>

          <div className="mb-5 grid gap-5 lg:grid-cols-2">
            <Card className="p-4">
              <CardTitle title="Age" hint="From purchase date · click a bar to filter the dashboard" />
              <BarList
                total={rows.length}
                items={AGE_BUCKETS.map((b) => ({
                  key: b.key,
                  label: b.label,
                  value: byAge[b.key],
                  color: b.key === "unknown" ? "var(--border-strong)" : b.key === "4plus" ? "var(--danger)" : b.key === "3to4" ? "var(--accent)" : "var(--primary)",
                  href: dashLink({ age: filters.age === b.key ? "" : b.key }),
                  active: filters.age === b.key,
                  listHref: assetsLink({ age: b.key, sort: "oldest" }),
                }))}
              />
            </Card>
            <Card className="p-4">
              <CardTitle title="Warranty" hint="Click a bar to filter the dashboard" />
              <BarList
                total={rows.length}
                items={WARRANTY_STATES.map((w) => ({
                  key: w.key,
                  label: w.label,
                  value: byWarranty[w.key],
                  color: w.color,
                  href: dashLink({ warranty: filters.warranty === w.key ? "" : w.key }),
                  active: filters.warranty === w.key,
                  listHref: assetsLink({ warranty: w.key, sort: "warranty" }),
                }))}
              />
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="px-4 pt-4">
              <CardTitle title="Model × status" hint="Click a number to open those assets" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="bg-surface-2 text-left text-[11px] font-semibold tracking-wider text-muted uppercase">
                  <tr>
                    <th className="px-5 py-2 font-medium">Model</th>
                    {usedStatuses.map((s) => (
                      <th key={s} className="px-3 py-2 text-right font-medium">
                        {STATUS_LABEL[s]}
                      </th>
                    ))}
                    <th className="px-5 py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {modelData.map((m) => (
                    <tr key={m.model} className="transition-colors duration-150 hover:bg-primary-soft/40">
                      <td className="px-5 py-2">{m.model}</td>
                      {usedStatuses.map((s) => (
                        <td key={s} className="px-3 py-2 text-right font-mono tabular-nums">
                          {m[s] ? (
                            <Link className="hover:text-primary hover:underline" href={assetsLink({ model: m.model, status: s })}>
                              {m[s]}
                            </Link>
                          ) : (
                            <span className="text-muted/50">·</span>
                          )}
                        </td>
                      ))}
                      <td className="px-5 py-2 text-right font-mono font-semibold tabular-nums">{m.total}</td>
                    </tr>
                  ))}
                  <tr className="bg-surface-2 font-medium">
                    <td className="px-5 py-2">Total</td>
                    {usedStatuses.map((s) => (
                      <td key={s} className="px-3 py-2 text-right font-mono tabular-nums">
                        {byStatus[s]}
                      </td>
                    ))}
                    <td className="px-5 py-2 text-right font-mono tabular-nums">{rows.length}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </>
  );
}

type BarItem = { key: string; label: string; value: number; color: string; href: string; listHref: string; active: boolean };

/** Horizontal bars as links: bar filters the dashboard, the count opens the asset list. */
function BarList({ items, total }: { items: BarItem[]; total: number }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((i) => (
        <li key={i.key} className="grid grid-cols-[130px_1fr_64px] items-center gap-3 text-[13px]">
          <Link
            href={i.href}
            className={`truncate rounded px-1 py-0.5 hover:text-primary ${i.active ? "bg-primary-soft font-semibold text-primary" : "text-text"}`}
            title={i.active ? "Remove this filter" : `Show only: ${i.label}`}
          >
            {i.label}
          </Link>
          <Link href={i.href} className="block h-5 rounded-sm bg-surface-2" aria-hidden tabIndex={-1}>
            <span
              className="block h-full rounded-sm transition-[width] duration-300"
              style={{ width: `${(i.value / max) * 100}%`, background: i.color, opacity: i.value ? 1 : 0 }}
            />
          </Link>
          <Link href={i.listHref} className="text-right font-mono tabular-nums hover:text-primary hover:underline" title="Open these assets">
            {i.value}
            <span className="ml-1 text-[11px] text-muted">{total ? `${Math.round((i.value / total) * 100)}%` : ""}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
