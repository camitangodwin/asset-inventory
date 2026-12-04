"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { passwordSchema, toFieldErrors, type FormState } from "@/lib/validation";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  password: z.string().min(1, "Enter your password").max(200),
});

export async function signIn(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { message: "Wrong email or password." };

  const { data: member } = await createAdminClient()
    .from("team_members")
    .select("user_id")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (!member) {
    await supabase.auth.signOut();
    return { message: "This account is not on the team. Ask an admin to invite you." };
  }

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

  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
