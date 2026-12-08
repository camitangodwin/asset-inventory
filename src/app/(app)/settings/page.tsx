import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader, formatDate, inputClass, inputBase, cn } from "@/components/ui";
import { AddDepartmentForm, AddMemberForm, ConfirmButton, HostnameRuleForm, ResetPasswordForm } from "./forms";
import { deleteDepartment, deleteHostnameRule, removeMember, renameDepartment, setMemberRole } from "./actions";
import { getHostnamePreview } from "@/lib/hostnames";
import { DEVICE_TYPES } from "@/lib/constants";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const me = await requireAdmin();
  const supabase = await createClient();
  const [{ data: members }, { data: departments }, rules] = await Promise.all([
    supabase.from("team_members").select("user_id, email, full_name, role, created_at").order("created_at"),
    supabase.from("departments").select("id, name, people(count)").order("name"),
    getHostnamePreview(),
  ]);
  const freeTypes = DEVICE_TYPES.filter((d) => !rules.some((r) => r.device_type === d));

  return (
    <>
      <PageHeader title="Settings" subtitle="Team access, departments and hostname rules" />

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="flex flex-col gap-6">
          <Card className="p-5">
            <h2 className="text-[14px] font-semibold">Add a team member</h2>
            <p className="mb-4 text-[13px] text-muted">Only people added here can sign in.</p>
            <AddMemberForm />
          </Card>

          <Card className="overflow-hidden">
            <h2 className="px-4 pt-4 pb-3 text-[14px] font-semibold">Team ({members?.length ?? 0})</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead className="bg-surface-2 text-left text-[11px] font-semibold tracking-wider text-muted uppercase">
                  <tr>
                    <th className="px-5 py-2 font-medium">Name</th>
                    <th className="px-3 py-2 font-medium">Role</th>
                    <th className="px-3 py-2 font-medium">Added</th>
                    <th className="px-5 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(members ?? []).map((m) => {
                    const isMe = m.user_id === me.userId;
                    return (
                      <tr key={m.user_id}>
                        <td className="px-5 py-2.5">
                          <p className="text-[14px] font-semibold">{m.full_name || "—"}{isMe ? <span className="ml-1 text-xs text-muted">(you)</span> : null}</p>
                          <p className="text-xs text-muted">{m.email}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          {isMe ? (
                            <span className="capitalize">{m.role}</span>
                          ) : (
                            <form action={setMemberRole} className="flex items-center gap-1">
                              <input type="hidden" name="user_id" value={m.user_id} />
                              <select name="role" defaultValue={m.role} className={cn(inputBase, "py-1")} aria-label="Role">
                                <option value="staff">Staff</option>
                                <option value="admin">Admin</option>
                              </select>
                              <button type="submit" className="rounded-md px-2 py-1 text-xs text-primary hover:bg-primary-soft">
                                Save
                              </button>
                            </form>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-muted">{formatDate(m.created_at)}</td>
                        <td className="px-5 py-2.5 text-right">
                          {!isMe ? (
                            <div className="flex flex-col items-end gap-1">
                              <ResetPasswordForm userId={m.user_id} email={m.email} />
                              <form action={removeMember}>
                              <input type="hidden" name="user_id" value={m.user_id} />
                              <ConfirmButton
                                label="Remove"
                                message={`Remove ${m.email}? They will no longer be able to sign in.`}
                                className="text-xs text-danger hover:underline"
                              />
                              </form>
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card id="hostnames" className="scroll-mt-6 p-5">
            <h2 className="text-[14px] font-semibold">Hostname rules</h2>
            <p className="mb-4 text-[13px] text-muted">
              Prefix + number, e.g. <span className="font-mono">SGSNGNBK0001</span>. Numbers already used in Assets are always skipped, so
              &ldquo;Start from&rdquo; only matters if you want to jump ahead.
            </p>
            <div className="mb-2 hidden gap-2 text-[11px] font-semibold tracking-wider text-muted uppercase sm:grid sm:grid-cols-[150px_1fr_80px_110px_auto]">
              <span>Device type</span>
              <span>Prefix</span>
              <span>Digits</span>
              <span>Start from</span>
              <span />
            </div>
            <div className="flex flex-col gap-3">
              {rules.map((r) => (
                <div key={r.device_type} className="flex items-start gap-2">
                  <div className="flex-1">
                    <HostnameRuleForm rule={r} deviceTypes={DEVICE_TYPES} />
                  </div>
                  <form action={deleteHostnameRule}>
                    <input type="hidden" name="device_type" value={r.device_type} />
                    <ConfirmButton
                      label="Remove"
                      message={`Stop auto-assigning hostnames for ${r.device_type}? Existing hostnames are kept.`}
                      className="h-9 rounded-md px-2 text-xs text-muted hover:text-danger"
                    />
                  </form>
                </div>
              ))}
              {freeTypes.length ? (
                <div className="border-t border-border pt-3">
                  <HostnameRuleForm deviceTypes={freeTypes} />
                </div>
              ) : null}
            </div>
          </Card>
        </div>

        <Card className="h-fit p-5">
          <h2 className="mb-3 text-[14px] font-semibold">Departments</h2>
          <AddDepartmentForm />
          <ul className="mt-4 divide-y divide-border">
            {(departments ?? []).map((d) => {
              const count = (d.people as unknown as { count: number }[])?.[0]?.count ?? 0;
              return (
                <li key={d.id} className="flex items-center gap-2 py-2">
                  <form action={renameDepartment} className="flex flex-1 items-center gap-1">
                    <input type="hidden" name="id" value={d.id} />
                    <input name="name" defaultValue={d.name} maxLength={80} required className={cn(inputClass, "py-1")} aria-label="Department name" />
                    <button type="submit" className="rounded-md px-2 py-1 text-xs text-primary hover:bg-primary-soft">
                      Save
                    </button>
                  </form>
                  <span className="w-16 text-right text-xs text-muted">{count} people</span>
                  <form action={deleteDepartment}>
                    <input type="hidden" name="id" value={d.id} />
                    <ConfirmButton
                      label="Delete"
                      message={`Delete ${d.name}? ${count} people will have no department.`}
                      className="rounded-md px-2 py-1 text-xs text-muted hover:text-danger"
                    />
                  </form>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}
