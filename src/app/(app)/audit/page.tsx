import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { safeSearchTerm } from "@/lib/asset-filters";
import { PAGE_SIZE } from "@/lib/constants";
import { Card, LinkButton, PageHeader, cn, formatDateTime, inputBase, inputClass } from "@/components/ui";

export const metadata: Metadata = { title: "Audit log" };

type LogRow = {
  id: number;
  created_at: string;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_label: string | null;
  summary: string;
  changes: Record<string, unknown> | null;
  ip: string | null;
};

const CATEGORIES: Record<string, string> = {
  asset: "Assets",
  person: "People",
  department: "Departments",
  member: "Team members",
  hostname_rule: "Hostname rules",
  auth: "Sign-ins & passwords",
  account: "My account",
};

const ACTION_LABEL: Record<string, string> = {
  "asset.create": "Asset added",
  "asset.update": "Asset edited",
  "asset.assign": "Assigned",
  "asset.loan": "Loaned",
  "asset.return": "Returned",
  "asset.status": "Status changed",
  "asset.delete": "Asset deleted",
  "asset.receive": "Received (invoice)",
  "asset.import": "Imported",
  "asset.export": "Exported",
  "person.create": "Person added",
  "person.update": "Person edited",
  "department.create": "Department added",
  "department.rename": "Department renamed",
  "department.delete": "Department deleted",
  "member.add": "Member added",
  "member.role": "Role changed",
  "member.remove": "Member removed",
  "member.reset_password": "Temp password set",
  "hostname_rule.create": "Rule added",
  "hostname_rule.update": "Rule changed",
  "hostname_rule.delete": "Rule deleted",
  "auth.sign_in": "Signed in",
  "auth.sign_out": "Signed out",
  "auth.sign_in_failed": "Failed sign-in",
  "auth.sign_in_blocked": "Blocked sign-in",
  "auth.password_change": "Password changed",
  "auth.password_change_failed": "Password change failed",
  "auth.set_password": "Password set",
  "account.rename": "Name changed",
};

/** Badge color by how much attention the action deserves. */
function tone(action: string) {
  if (/\.delete$|\.remove$|_failed$|_blocked$/.test(action)) return "bg-danger/10 text-danger";
  if (/^member\.|^hostname_rule\.|reset_password|password_change$|\.role$/.test(action)) return "bg-amber-500/15 text-amber-700 dark:text-amber-300";
  if (/\.create$|\.add$|\.receive$|\.import$/.test(action)) return "bg-emerald-600/10 text-emerald-700 dark:text-emerald-300";
  if (/^auth\./.test(action)) return "bg-surface-2 text-muted";
  return "bg-primary-soft text-primary";
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const fmt = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

function Changes({ changes }: { changes: Record<string, unknown> }) {
  const entries = Object.entries(changes);
  return (
    <dl className="grid gap-x-4 gap-y-1 text-[12px] sm:grid-cols-[minmax(110px,auto)_1fr]">
      {entries.map(([field, value]) => {
        const isDiff = Array.isArray(value) && value.length === 2 && value.every((v) => v === null || typeof v !== "object");
        const isList = Array.isArray(value) && !isDiff;
        return (
          <div key={field} className="contents">
            <dt className="font-medium text-muted">{field.replaceAll("_", " ")}</dt>
            <dd className="min-w-0 break-words">
              {isDiff ? (
                <>
                  <span className="text-muted line-through decoration-muted/50">{fmt((value as unknown[])[0])}</span>
                  <span className="mx-1.5 text-muted">→</span>
                  <span className="font-medium text-text">{fmt((value as unknown[])[1])}</span>
                </>
              ) : isList ? (
                <ul className="max-h-60 overflow-y-auto font-mono text-[11px]">
                  {(value as unknown[]).map((item, i) => (
                    <li key={i}>
                      {item && typeof item === "object"
                        ? Object.entries(item as Record<string, unknown>)
                            .filter(([k]) => k !== "id")
                            .map(([, v]) => fmt(v))
                            .join(" · ")
                        : fmt(item)}
                    </li>
                  ))}
                </ul>
              ) : value && typeof value === "object" ? (
                <span className="font-mono text-[11px]">
                  {Object.entries(value as Record<string, unknown>)
                    .map(([k, v]) => `${k}: ${fmt(v)}`)
                    .join(", ")}
                </span>
              ) : (
                fmt(value)
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  await requireAdmin();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = safeSearchTerm(one(sp.q).slice(0, 100));
  const category = one(sp.category) in CATEGORIES ? one(sp.category) : "";
  const actor = one(sp.actor).slice(0, 200).toLowerCase();
  const from = DATE.test(one(sp.from)) ? one(sp.from) : "";
  const to = DATE.test(one(sp.to)) ? one(sp.to) : "";
  const page = Math.min(1000, Math.max(1, Number(one(sp.page)) || 1));

  const supabase = await createClient();
  let query = supabase
    .from("audit_logs")
    .select("id, created_at, actor_email, action, entity_type, entity_id, entity_label, summary, changes, ip", { count: "exact" });
  if (q) query = query.or(`summary.ilike.%${q}%,entity_label.ilike.%${q}%,actor_email.ilike.%${q}%`);
  if (category) query = query.eq("entity_type", category);
  if (actor) query = query.eq("actor_email", actor);
  // Dates are the team's local day (UTC+8).
  if (from) query = query.gte("created_at", `${from}T00:00:00+08:00`);
  if (to) query = query.lte("created_at", `${to}T23:59:59.999+08:00`);

  const start = (page - 1) * PAGE_SIZE;
  const [{ data, count, error }, { data: team }] = await Promise.all([
    query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(start, start + PAGE_SIZE - 1),
    supabase.from("team_members").select("email").order("email"),
  ]);
  const rows = (data ?? []) as LogRow[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const missingTable = error?.code === "42P01" || error?.code === "PGRST205";
  const filtered = Boolean(q || category || actor || from || to);

  const link = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (category) params.set("category", category);
    if (actor) params.set("actor", actor);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("page", String(p));
    return `/audit?${params}`;
  };

  const entityHref = (r: LogRow) => {
    if (!r.entity_id || r.action.endsWith(".delete")) return null;
    if (r.entity_type === "asset") return `/assets/${r.entity_id}`;
    if (r.entity_type === "person") return `/people/${r.entity_id}`;
    return null;
  };

  return (
    <>
      <PageHeader
        title="Audit log"
        subtitle={
          <>
            Every change, sign-in and export, newest first. Entries can&apos;t be edited or deleted. Times are UTC+8.
            {total ? ` ${total.toLocaleString()} ${filtered ? "matching " : ""}entries.` : ""}
          </>
        }
      />

      <form action="/audit" method="get" className="mb-4 flex flex-wrap items-end gap-2">
        <input type="search" name="q" defaultValue={q} placeholder="Search serial, hostname, name, email" className={cn(inputClass, "sm:w-72")} aria-label="Search the audit log" />
        <select name="category" defaultValue={category} className={inputBase} aria-label="Category">
          <option value="">All categories</option>
          {Object.entries(CATEGORIES).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <select name="actor" defaultValue={actor} className={inputBase} aria-label="Done by">
          <option value="">Anyone</option>
          {(team ?? []).map((m) => (
            <option key={m.email} value={m.email}>
              {m.email}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-[12px] text-muted">
          From
          <input type="date" name="from" defaultValue={from} className={inputBase} />
        </label>
        <label className="flex items-center gap-1.5 text-[12px] text-muted">
          To
          <input type="date" name="to" defaultValue={to} className={inputBase} />
        </label>
        <button type="submit" className="h-9 rounded-md border border-border bg-surface px-3 text-[13px] hover:bg-surface-2">
          Filter
        </button>
        {filtered ? (
          <Link href="/audit" className="h-9 px-2 text-[13px] leading-9 text-primary hover:underline">
            Clear
          </Link>
        ) : null}
      </form>

      {missingTable ? (
        <Card className="p-6 text-sm">
          The audit log table doesn&apos;t exist yet. Run <code className="font-mono">supabase/migrations/20261209000000_audit_logs.sql</code> in the Supabase SQL editor.
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-border">
            {rows.map((r) => {
              const href = entityHref(r);
              const hasDetails = !!r.changes && Object.keys(r.changes).length > 0;
              const head = (
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <time dateTime={r.created_at} className="w-40 shrink-0 font-mono text-[11px] text-muted tabular-nums">
                    {formatDateTime(r.created_at, true)}
                  </time>
                  <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap", tone(r.action))}>
                    {ACTION_LABEL[r.action] ?? r.action}
                  </span>
                  <span className="min-w-0 flex-1 text-[13px]">
                    {r.entity_label ? (
                      href ? (
                        <Link href={href} className="mr-1.5 font-mono text-[12px] font-medium text-primary hover:underline">
                          {r.entity_label}
                        </Link>
                      ) : (
                        <span className="mr-1.5 font-mono text-[12px] font-medium">{r.entity_label}</span>
                      )
                    ) : null}
                    <span className="text-text/90">{r.summary}</span>
                  </span>
                  <span className="text-[12px] text-muted">
                    {r.actor_email ?? "—"}
                    {r.ip ? <span className="ml-2 font-mono text-[11px] opacity-70">{r.ip}</span> : null}
                  </span>
                </div>
              );
              return (
                <li key={r.id} className="px-4 py-2.5">
                  {hasDetails ? (
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-start gap-2 [&::-webkit-details-marker]:hidden">
                        <svg viewBox="0 0 24 24" className="mt-1 size-3 shrink-0 text-muted transition-transform duration-150 group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                          <path d="m9 6 6 6-6 6" />
                        </svg>
                        <div className="min-w-0 flex-1">{head}</div>
                      </summary>
                      <div className="mt-2 ml-5 rounded-md border border-border bg-surface-2/60 p-3">
                        <Changes changes={r.changes!} />
                      </div>
                    </details>
                  ) : (
                    <div className="flex items-start gap-2">
                      <span className="size-3 shrink-0" aria-hidden />
                      <div className="min-w-0 flex-1">{head}</div>
                    </div>
                  )}
                </li>
              );
            })}
            {rows.length === 0 ? <li className="px-4 py-12 text-center text-sm text-muted">{filtered ? "No entries match these filters." : "Nothing logged yet."}</li> : null}
          </ul>
        </Card>
      )}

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
