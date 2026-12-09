import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getPeopleOptions } from "@/lib/data";
import { ASSET_SELECT, type AssetRow } from "@/lib/asset-filters";
import { STATUS_LABEL, requestTime, type Status } from "@/lib/constants";
import { formatAge } from "@/lib/asset-age";
import { Card, LinkButton, PageHeader, StatusBadge, formatDate, formatDateTime } from "@/components/ui";
import { AssignPanel } from "./assign-panel";
import { deleteAsset } from "../actions";
import { ConfirmDelete } from "./confirm-delete";

export const metadata: Metadata = { title: "Asset" };

const UUID = /^[0-9a-f-]{36}$/i;

type EventRow = {
  id: string;
  action: string;
  from_status: Status | null;
  to_status: Status | null;
  note: string | null;
  actor_email: string | null;
  created_at: string;
  person: { id: string; full_name: string } | null;
};

const ACTION_LABEL: Record<string, string> = {
  created: "Added",
  imported: "Imported",
  updated: "Details edited",
  assigned: "Assigned to",
  loaned: "Loaned to",
  returned: "Returned by",
  status_changed: "Status changed",
};

export default async function AssetPage({ params }: PageProps<"/assets/[id]">) {
  const member = await requireMember();
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const [{ data }, { data: eventData }, people] = await Promise.all([
    supabase.from("assets").select(ASSET_SELECT).eq("id", id).maybeSingle(),
    supabase
      .from("asset_events")
      .select("id, action, from_status, to_status, note, actor_email, created_at, person:people(id, full_name)")
      .eq("asset_id", id)
      .order("created_at", { ascending: false })
      .limit(100),
    getPeopleOptions(),
  ]);
  if (!data) notFound();
  const asset = data as unknown as AssetRow;
  const events = (eventData ?? []) as unknown as EventRow[];

  const warrantyDays = asset.warranty_end
    ? Math.round((new Date(`${asset.warranty_end}T00:00:00`).getTime() - requestTime()) / 86_400_000)
    : null;

  const details: [string, React.ReactNode][] = [
    ["Asset tag", <span key="t" className="font-mono">{asset.asset_tag ?? "—"}</span>],
    ["Computer name", <span key="c" className="font-mono">{asset.computer_name ?? "—"}</span>],
    ["Serial #", <span key="s" className="font-mono">{asset.serial_number}</span>],
    ["Model", asset.model],
    ["Device", asset.device_type],
    ["Purchase date", formatDate(asset.purchase_date)],
    ["Age", formatAge(asset.purchase_date, requestTime()) ?? "—"],
    [
      "Warranty ends",
      <span key="w">
        {formatDate(asset.warranty_end)}
        {warrantyDays !== null && warrantyDays < 0 ? <span className="ml-2 text-xs text-danger">expired</span> : null}
        {warrantyDays !== null && warrantyDays >= 0 && warrantyDays <= 90 ? (
          <span className="ml-2 text-xs text-amber-600">in {warrantyDays} days</span>
        ) : null}
      </span>,
    ],
    ["Last updated", formatDateTime(asset.updated_at)],
  ];

  return (
    <>
      <div className="mb-2 text-sm">
        <Link href="/assets" className="text-muted hover:text-primary">
          ← Assets
        </Link>
      </div>
      <PageHeader
        title={asset.asset_tag ?? asset.serial_number}
        subtitle={
          <span className="flex items-center gap-2">
            {asset.model} <StatusBadge status={asset.status} />
          </span>
        }
        actions={<LinkButton href={`/assets/${asset.id}/edit`} variant="secondary">Edit</LinkButton>}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-6">
          <Card className="p-5">
            <h2 className="mb-3 text-[14px] font-semibold">Details</h2>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {details.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="mt-0.5">{v}</dd>
                </div>
              ))}
            </dl>
            {asset.notes ? (
              <div className="mt-4 border-t border-border pt-4 text-sm">
                <p className="text-xs text-muted">Notes</p>
                <p className="mt-1 whitespace-pre-wrap">{asset.notes}</p>
              </div>
            ) : null}
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 text-[14px] font-semibold">History</h2>
            {events.length === 0 ? (
              <p className="text-sm text-muted">No history yet.</p>
            ) : (
              <ol className="relative flex flex-col gap-4 border-l border-border pl-5">
                {events.map((ev) => (
                  <li key={ev.id} className="text-sm">
                    <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full border-2 border-surface bg-primary" />
                    <p>
                      <span className="text-[14px] font-semibold">{ACTION_LABEL[ev.action] ?? ev.action}</span>
                      {ev.person ? (
                        <>
                          {" "}
                          <Link href={`/people/${ev.person.id}`} className="text-primary hover:underline">
                            {ev.person.full_name}
                          </Link>
                        </>
                      ) : null}
                      {ev.from_status && ev.to_status && ev.from_status !== ev.to_status ? (
                        <span className="text-muted">
                          {" "}
                          · {STATUS_LABEL[ev.from_status]} → {STATUS_LABEL[ev.to_status]}
                        </span>
                      ) : null}
                    </p>
                    {ev.note ? <p className="mt-0.5 text-muted">“{ev.note}”</p> : null}
                    <p className="mt-0.5 text-xs text-muted">
                      {formatDateTime(ev.created_at)}
                      {ev.actor_email ? ` · by ${ev.actor_email}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card className="p-5">
            <h2 className="mb-3 text-[14px] font-semibold">Current holder</h2>
            {asset.person ? (
              <div className="text-sm">
                <Link href={`/people/${asset.person.id}`} className="font-medium text-primary hover:underline">
                  {asset.person.full_name}
                </Link>
                <p className="text-muted">{asset.person.department?.name ?? "No department"}</p>
                <p className="mt-1 text-xs text-muted">Since {formatDate(asset.date_assigned)}</p>
              </div>
            ) : (
              <p className="text-sm text-muted">Not assigned to anyone.</p>
            )}
          </Card>

          <AssignPanel assetId={asset.id} status={asset.status} hasHolder={Boolean(asset.assigned_to)} people={people} />

          {member.role === "admin" ? (
            <Card className="p-5">
              <h2 className="mb-1 font-medium">Delete asset</h2>
              <p className="mb-3 text-sm text-muted">Removes the asset and its history. Prefer “Retired” for disposed units.</p>
              <ConfirmDelete action={deleteAsset} id={asset.id} label={asset.asset_tag ?? asset.serial_number} />
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
