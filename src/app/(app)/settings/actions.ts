"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { memberOrNull } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { departmentSchema, inviteSchema, toFieldErrors, type FormState } from "@/lib/validation";

const NOT_ALLOWED: FormState = { message: "Only admins can do this." };

export async function addDepartment(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await memberOrNull("admin"))) return NOT_ALLOWED;
  const parsed = departmentSchema.safeParse({ name: fd.get("name") });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };
  const { error } = await createAdminClient().from("departments").insert(parsed.data);
  if (error) return { errors: { name: error.code === "23505" ? "That department already exists" : "Could not save" } };
  revalidatePath("/", "layout");
  return { ok: true, message: `Added ${parsed.data.name}.` };
}

export async function renameDepartment(fd: FormData) {
  if (!(await memberOrNull("admin"))) return;
  const id = z.uuid().safeParse(fd.get("id"));
  const parsed = departmentSchema.safeParse({ name: fd.get("name") });
  if (!id.success || !parsed.success) return;
  await createAdminClient().from("departments").update(parsed.data).eq("id", id.data);
  revalidatePath("/", "layout");
}

export async function deleteDepartment(fd: FormData) {
  if (!(await memberOrNull("admin"))) return;
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return;
  // People in this department keep their records; their department becomes empty.
  await createAdminClient().from("departments").delete().eq("id", id.data);
  revalidatePath("/", "layout");
}

export async function inviteMember(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await memberOrNull("admin");
  if (!admin) return NOT_ALLOWED;
  const parsed = inviteSchema.safeParse({
    email: fd.get("email"),
    confirm_email: fd.get("confirm_email"),
    full_name: fd.get("full_name"),
    role: fd.get("role"),
  });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };
  const { email, full_name, role } = parsed.data;

  const db = createAdminClient();
  const { data: existing } = await db.from("team_members").select("user_id").eq("email", email).maybeSingle();
  if (existing) return { errors: { email: "Already on the team" } };

  const { data, error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo: `${env.siteUrl}/set-password` });
  if (error || !data.user) {
    return { message: `Invite failed: ${error?.message ?? "unknown error"}. Check the email settings in Supabase.` };
  }

  const { error: tmErr } = await db.from("team_members").insert({ user_id: data.user.id, email, full_name, role });
  if (tmErr) return { message: "Invite sent, but adding to the team failed. Try again." };

  revalidatePath("/settings");
  return { ok: true, message: `Invite sent to ${email}.` };
}

export async function setMemberRole(fd: FormData) {
  const admin = await memberOrNull("admin");
  if (!admin) return;
  const userId = z.uuid().safeParse(fd.get("user_id"));
  const role = z.enum(["admin", "staff"]).safeParse(fd.get("role"));
  if (!userId.success || !role.success || userId.data === admin.userId) return; // can't demote yourself
  await createAdminClient().from("team_members").update({ role: role.data }).eq("user_id", userId.data);
  revalidatePath("/settings");
}

export async function removeMember(fd: FormData) {
  const admin = await memberOrNull("admin");
  if (!admin) return;
  const userId = z.uuid().safeParse(fd.get("user_id"));
  if (!userId.success || userId.data === admin.userId) return; // can't remove yourself
  const db = createAdminClient();
  await db.from("team_members").delete().eq("user_id", userId.data);
  // Also delete the login so the person can no longer sign in at all.
  await db.auth.admin.deleteUser(userId.data);
  revalidatePath("/settings");
}
