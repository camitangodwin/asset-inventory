import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDepartments } from "@/lib/data";
import type { Status } from "@/lib/constants";
import { Card, PageHeader, StatusBadge, formatDate } from "@/components/ui";
import { PersonForm } from "../person-form";
import { updatePerson } from "../actions";

export const metadata: Metadata = { title: "Person" };

const UUID = /^[0-9a-f-]{36}$/i;

type Held = { id: string; asset_tag: string | null; model: string; device_type: string; serial_number: string; status: Status; date_assigned: string | null };
type Past = { id: string; action: string; created_at: string; asset: { id: string; asset_tag: string | null; model: string; serial_number: string } | null };

export default async function PersonPage({ params }: PageProps<"/people/[id]">) {
  await requireMember();
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: person }, { data: held }, { data: past }, departments] = await Promise.all([
    supabase.from("people").select("id, full_name, email, employee_no, department_id, is_active, department:departments(name)").eq("id", id).maybeSingle(),
    supabase.from("assets").select("id, asset_tag, model, device_type, serial_number, status, date_assigned").eq("assigned_to", id).order("date_assigned", { ascending: false }),
    supabase
      .from("asset_events")
      .select("id, action, created_at, asset:assets(id, asset_tag, model, serial_number)")
      .eq("person_id", id)
      .in("action", ["assigned", "loaned", "returned"])
      .order("created_at", { ascending: false })
      .limit(50),
    getDepartments(),
  ]);
  if (!person) notFound();
  const heldRows = (held ?? []) as Held[];
  const pastRows = (past ?? []) as unknown as Past[];
  const dept = (person as unknown as { department: { name: string } | null }).department;

  return (
    <>
      <div className="mb-2 text-sm">
        <Link href="/people" className="text-muted hover:text-primary">
          ← People
        </Link>
      </div>
      <PageHeader title={person.full_name} subtitle={`${dept?.name ?? "No department"}${person.is_active ? "" : " · inactive"}`} />

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-6">
          <Card className="overflow-hidden">
            <h2 className="px-4 pt-4 pb-3 text-[14px] font-semibold">Assets held ({heldRows.length})</h2>
            {heldRows.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted">No assets right now.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead className="bg-surface-2 text-left text-[11px] font-semibold tracking-wider text-muted uppercase">
                    <tr>
                      <th className="px-5 py-2 font-medium">Asset tag</th>
                      <th className="px-3 py-2 font-medium">Model</th>
                      <th className="px-3 py-2 font-medium">Device</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-5 py-2 font-medium">Since</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {heldRows.map((a) => (
                      <tr key={a.id}>
                        <td className="px-5 py-2 font-mono text-xs">
                          <Link href={`/assets/${a.id}`} className="text-primary hover:underline">
                            {a.asset_tag ?? a.serial_number}
                          </Link>
                        </td>
                        <td className="px-3 py-2">{a.model}</td>
                        <td className="px-3 py-2">{a.device_type}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={a.status} />
                        </td>
                        <td className="px-5 py-2 whitespace-nowrap">{formatDate(a.date_assigned)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 text-[14px] font-semibold">Asset history</h2>
            {pastRows.length === 0 ? (
              <p className="text-sm text-muted">No history yet.</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {pastRows.map((e) => (
                  <li key={e.id} className="flex flex-wrap gap-x-2">
                    <span className="w-28 text-muted">{formatDate(e.created_at)}</span>
                    <span className="capitalize">{e.action}</span>
                    {e.asset ? (
                      <Link href={`/assets/${e.asset.id}`} className="text-primary hover:underline">
                        {e.asset.asset_tag ?? e.asset.serial_number} · {e.asset.model}
                      </Link>
                    ) : (
                      <span className="text-muted">(deleted asset)</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card className="h-fit p-5">
          <h2 className="mb-3 text-[14px] font-semibold">Details</h2>
          <PersonForm action={updatePerson} departments={departments} person={person} />
        </Card>
      </div>
    </>
  );
}
