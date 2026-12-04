import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader, formatDate, inputClass, inputBase, cn } from "@/components/ui";
import { AddDepartmentForm, AddMemberForm, ConfirmButton, ResetPasswordForm } from "./forms";
import { deleteDepartment, removeMember, renameDepartment, setMemberRole } from "./actions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const me = await requireAdmin();
  const supabase = await createClient();
  const [{ data: members }, { data: departments }] = await Promise.all([
    supabase.from("team_members").select("user_id, email, full_name, role, created_at").order("created_at"),
    supabase.from("departments").select("id, name, people(count)").order("name"),
  ]);

  return (
    <>
      <PageHeader title="Settings" subtitle="Team access and departments" />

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
