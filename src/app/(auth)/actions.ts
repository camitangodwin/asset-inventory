"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { changePasswordSchema, passwordSchema, toFieldErrors, type FormState } from "@/lib/validation";
import { getMember } from "@/lib/auth";
import { audit } from "@/lib/audit";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  password: z.string().min(1, "Enter your password").max(200),
});

export async function signIn(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    await audit(null, {
      action: "auth.sign_in_failed",
      entityType: "auth",
      entityLabel: parsed.data.email,
      summary: `Failed sign-in for ${parsed.data.email}`,
    });
    return { message: "Wrong email or password." };
  }

  const { data: member } = await createAdminClient()
    .from("team_members")
    .select("user_id")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (!member) {
    await supabase.auth.signOut();
    await audit(
      { userId: data.user.id, email: parsed.data.email },
      { action: "auth.sign_in_blocked", entityType: "auth", entityLabel: parsed.data.email, summary: "Sign-in blocked: account is not on the team" }
    );
    return { message: "This account is not on the team. Ask an admin to invite you." };
  }
  await audit({ userId: data.user.id, email: parsed.data.email }, { action: "auth.sign_in", entityType: "auth", entityLabel: parsed.data.email, summary: "Signed in" });

  redirect("/");
}

export async function requestPasswordReset(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = z.email().safeParse(String(fd.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { errors: { email: "Enter a valid email" } };

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${env.siteUrl}/set-password` });
  // Same answer whether or not the account exists.
  return { ok: true, message: "If that email is on the team, a reset link is on its way." };
}

export async function setPassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = passwordSchema.safeParse({ password: fd.get("password"), confirm: fd.get("confirm") });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { message: "Your link has expired. Ask for a new invite or reset link." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { message: error.message };
  await createAdminClient().auth.admin.updateUserById(data.user.id, { app_metadata: { must_change_password: false } });
  await audit(
    { userId: data.user.id, email: data.user.email ?? "" },
    { action: "auth.set_password", entityType: "auth", entityLabel: data.user.email ?? null, summary: "Set password from invite or reset link" }
  );
  // Get a fresh token so the cleared flag is in the session right away.
  await supabase.auth.refreshSession();

  redirect("/");
}

/** Signed-in user changes their own password (also used for the forced first-login change). */
export async function changePassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const member = await getMember();
  if (!member) return { message: "Your session expired. Sign in again." };

  const parsed = changePasswordSchema.safeParse({
    current: fd.get("current"),
    password: fd.get("password"),
    confirm: fd.get("confirm"),
  });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  // Re-check the current password so a left-open session can't be used to take over the account.
  const { error: authErr } = await supabase.auth.signInWithPassword({ email: member.email, password: parsed.data.current });
  if (authErr) {
    await audit(member, { action: "auth.password_change_failed", entityType: "auth", entityLabel: member.email, summary: "Password change failed: wrong current password" });
    return { errors: { current: "Current password is wrong" } };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { message: error.message };
  await createAdminClient().auth.admin.updateUserById(member.userId, { app_metadata: { must_change_password: false } });
  await supabase.auth.refreshSession();
  await audit(member, { action: "auth.password_change", entityType: "auth", entityLabel: member.email, summary: "Changed own password" });

  if (fd.get("from") === "forced") redirect("/");
  return { ok: true, message: "Password changed." };
}

export async function signOut() {
  const member = await getMember();
  if (member) await audit(member, { action: "auth.sign_out", entityType: "auth", entityLabel: member.email, summary: "Signed out" });
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
