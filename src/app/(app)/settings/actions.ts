"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { memberOrNull } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { audit, diff } from "@/lib/audit";
import {
  addMemberSchema,
  departmentSchema,
  hostnameRuleSchema,
  resetPasswordSchema,
  toFieldErrors,
  type FormState,
} from "@/lib/validation";
import { DEVICE_TYPES } from "@/lib/constants";

const NOT_ALLOWED: FormState = { message: "Only admins can do this." };

export async function addDepartment(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await memberOrNull("admin");
  if (!admin) return NOT_ALLOWED;
  const parsed = departmentSchema.safeParse({ name: fd.get("name") });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };
  const { data, error } = await createAdminClient().from("departments").insert(parsed.data).select("id").single();
  if (error) return { errors: { name: error.code === "23505" ? "That department already exists" : "Could not save" } };
  await audit(admin, {
    action: "department.create",
    entityType: "department",
    entityId: data.id,
    entityLabel: parsed.data.name,
    summary: `Added department ${parsed.data.name}`,
  });
  revalidatePath("/", "layout");
  return { ok: true, message: `Added ${parsed.data.name}.` };
}

export async function renameDepartment(fd: FormData) {
  const admin = await memberOrNull("admin");
  if (!admin) return;
  const id = z.uuid().safeParse(fd.get("id"));
  const parsed = departmentSchema.safeParse({ name: fd.get("name") });
  if (!id.success || !parsed.success) return;
  const db = createAdminClient();
  const { data: before } = await db.from("departments").select("name").eq("id", id.data).maybeSingle();
  const { error } = await db.from("departments").update(parsed.data).eq("id", id.data);
  if (!error && before && before.name !== parsed.data.name) {
    await audit(admin, {
      action: "department.rename",
      entityType: "department",
      entityId: id.data,
      entityLabel: parsed.data.name,
      summary: `Renamed department ${before.name} → ${parsed.data.name}`,
      changes: { name: [before.name, parsed.data.name] },
    });
  }
  revalidatePath("/", "layout");
}

export async function deleteDepartment(fd: FormData) {
  const admin = await memberOrNull("admin");
  if (!admin) return;
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return;
  // People in this department keep their records; their department becomes empty.
  const db = createAdminClient();
  const { data: before } = await db.from("departments").select("name").eq("id", id.data).maybeSingle();
  const { error } = await db.from("departments").delete().eq("id", id.data);
  if (!error && before) {
    await audit(admin, {
      action: "department.delete",
      entityType: "department",
      entityId: id.data,
      entityLabel: before.name,
      summary: `Deleted department ${before.name}`,
    });
  }
  revalidatePath("/", "layout");
}

/** Finds a Supabase Auth user by email (paged; fine for team-sized projects). */
async function findAuthUserByEmail(db: ReturnType<typeof createAdminClient>, email: string) {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

export async function addMember(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await memberOrNull("admin");
  if (!admin) return NOT_ALLOWED;
  const parsed = addMemberSchema.safeParse({
    email: fd.get("email"),
    confirm_email: fd.get("confirm_email"),
    full_name: fd.get("full_name"),
    role: fd.get("role"),
    mode: fd.get("mode"),
    password: fd.get("password") ?? "",
    confirm_password: fd.get("confirm_password") ?? "",
  });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };
  const { email, full_name, role, mode, password } = parsed.data;

  const db = createAdminClient();
  const { data: onTeam } = await db.from("team_members").select("user_id").eq("email", email).maybeSingle();
  if (onTeam) return { errors: { email: "Already on the team" } };

  let userId: string;
  let note: string;
  const existing = await findAuthUserByEmail(db, email);

  if (existing) {
    // Account already exists in Supabase Auth (e.g. made in the dashboard): just add it to the team.
    userId = existing.id;
    if (mode === "password") {
      const { error } = await db.auth.admin.updateUserById(userId, {
        password,
        email_confirm: true,
        app_metadata: { must_change_password: true },
      });
      if (error) return { message: `Could not set the password: ${error.message}` };
      note = `${email} already had an account. Added to the team with the temporary password.`;
    } else {
      note = `${email} already had an account and was added to the team. They can sign in with their existing password.`;
    }
  } else if (mode === "password") {
    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name },
      app_metadata: { must_change_password: true },
    });
    if (error || !data.user) return { message: `Could not create the account: ${error?.message ?? "unknown error"}` };
    userId = data.user.id;
    note = `Added ${email}. Give them the temporary password. They must change it on first sign-in.`;
  } else {
    const { data, error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo: `${env.siteUrl}/set-password` });
    if (error || !data.user) {
      return { message: `Invite failed: ${error?.message ?? "unknown error"}. Use a temporary password instead, or set up SMTP in Supabase.` };
    }
    userId = data.user.id;
    note = `Invite sent to ${email}.`;
  }

  const { error: tmErr } = await db.from("team_members").insert({ user_id: userId, email, full_name, role });
  if (tmErr) return { message: "The account exists, but adding it to the team failed. Try again." };
  await audit(admin, {
    action: "member.add",
    entityType: "member",
    entityId: userId,
    entityLabel: email,
    summary: `Added ${email} as ${role} (${existing ? "existing account" : mode === "password" ? "temporary password" : "email invite"})`,
    changes: { role: [null, role], full_name: [null, full_name] },
  });

  revalidatePath("/settings");
  return { ok: true, message: note };
}

export async function resetMemberPassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await memberOrNull("admin");
  if (!admin) return NOT_ALLOWED;
  const parsed = resetPasswordSchema.safeParse({
    user_id: fd.get("user_id"),
    password: fd.get("password"),
    confirm_password: fd.get("confirm_password"),
  });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };
  if (parsed.data.user_id === admin.userId) return { message: "Use My account to change your own password." };

  const db = createAdminClient();
  const { data: member } = await db.from("team_members").select("email").eq("user_id", parsed.data.user_id).maybeSingle();
  if (!member) return { message: "That person is not on the team." };

  const { error } = await db.auth.admin.updateUserById(parsed.data.user_id, {
    password: parsed.data.password,
    app_metadata: { must_change_password: true },
  });
  if (error) return { message: `Could not reset: ${error.message}` };
  await audit(admin, {
    action: "member.reset_password",
    entityType: "member",
    entityId: parsed.data.user_id,
    entityLabel: member.email,
    summary: `Set a temporary password for ${member.email}`,
  });
  return { ok: true, message: `New temporary password set for ${member.email}. They must change it when they sign in.` };
}

export async function setMemberRole(fd: FormData) {
  const admin = await memberOrNull("admin");
  if (!admin) return;
  const userId = z.uuid().safeParse(fd.get("user_id"));
  const role = z.enum(["admin", "staff"]).safeParse(fd.get("role"));
  if (!userId.success || !role.success || userId.data === admin.userId) return; // can't demote yourself
  const db = createAdminClient();
  const { data: before } = await db.from("team_members").select("email, role").eq("user_id", userId.data).maybeSingle();
  const { error } = await db.from("team_members").update({ role: role.data }).eq("user_id", userId.data);
  if (!error && before && before.role !== role.data) {
    await audit(admin, {
      action: "member.role",
      entityType: "member",
      entityId: userId.data,
      entityLabel: before.email,
      summary: `Changed ${before.email} from ${before.role} to ${role.data}`,
      changes: { role: [before.role, role.data] },
    });
  }
  revalidatePath("/settings");
}

export async function removeMember(fd: FormData) {
  const admin = await memberOrNull("admin");
  if (!admin) return;
  const userId = z.uuid().safeParse(fd.get("user_id"));
  if (!userId.success || userId.data === admin.userId) return; // can't remove yourself
  const db = createAdminClient();
  const { data: before } = await db.from("team_members").select("email, role").eq("user_id", userId.data).maybeSingle();
  await db.from("team_members").delete().eq("user_id", userId.data);
  if (before) {
    await audit(admin, {
      action: "member.remove",
      entityType: "member",
      entityId: userId.data,
      entityLabel: before.email,
      summary: `Removed ${before.email} (${before.role}) and deleted their login`,
    });
  }
  // Also delete the login so the person can no longer sign in at all.
  await db.auth.admin.deleteUser(userId.data);
  revalidatePath("/settings");
}

/** Adds or edits the hostname rule for a device type. */
export async function saveHostnameRule(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await memberOrNull("admin");
  if (!admin) return NOT_ALLOWED;
  const parsed = hostnameRuleSchema.safeParse({
    device_type: fd.get("device_type"),
    prefix: fd.get("prefix"),
    digits: fd.get("digits"),
    next_number: fd.get("next_number"),
  });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };
  const { next_number, digits } = parsed.data;
  if (next_number >= 10 ** digits) return { errors: { next_number: `Too big for ${digits} digit${digits === 1 ? "" : "s"}` } };

  const db = createAdminClient();
  const { data: before } = await db
    .from("hostname_rules")
    .select("prefix, digits, next_number")
    .eq("device_type", parsed.data.device_type)
    .maybeSingle();
  const { error } = await db
    .from("hostname_rules")
    .upsert({ ...parsed.data, updated_at: new Date().toISOString() }, { onConflict: "device_type" });
  if (error) {
    if (error.code === "23505") return { errors: { prefix: "Another device type already uses this prefix" } };
    if (error.code === "42P01" || error.code === "PGRST205") return { message: "Run the hostname_rules SQL in Supabase first." };
    return { message: "Could not save the rule." };
  }
  const changes = diff(before, parsed.data, ["prefix", "digits", "next_number"]);
  if (changes) {
    await audit(admin, {
      action: before ? "hostname_rule.update" : "hostname_rule.create",
      entityType: "hostname_rule",
      entityId: parsed.data.device_type,
      entityLabel: parsed.data.device_type,
      summary: `${before ? "Changed" : "Added"} hostname rule for ${parsed.data.device_type}: ${parsed.data.prefix} (${parsed.data.digits} digits, next ${parsed.data.next_number})`,
      changes,
    });
  }
  revalidatePath("/", "layout");
  return { ok: true, message: `Saved. Numbers already used in Assets are skipped automatically.` };
}

export async function deleteHostnameRule(fd: FormData) {
  const admin = await memberOrNull("admin");
  if (!admin) return;
  const type = z.enum(DEVICE_TYPES).safeParse(fd.get("device_type"));
  if (!type.success) return;
  const db = createAdminClient();
  const { data: before } = await db.from("hostname_rules").select("prefix, digits, next_number").eq("device_type", type.data).maybeSingle();
  const { error } = await db.from("hostname_rules").delete().eq("device_type", type.data);
  if (!error && before) {
    await audit(admin, {
      action: "hostname_rule.delete",
      entityType: "hostname_rule",
      entityId: type.data,
      entityLabel: type.data,
      summary: `Deleted hostname rule for ${type.data} (${before.prefix})`,
      changes: diff(before, {}, ["prefix", "digits", "next_number"]),
    });
  }
  revalidatePath("/", "layout");
}
