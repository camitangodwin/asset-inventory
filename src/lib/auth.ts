import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type Member = {
  userId: string;
  email: string;
  fullName: string;
  role: "admin" | "staff";
};

/** Verifies the session cookie with Supabase, then looks the user up in team_members. */
export const getMember = cache(async (): Promise<Member | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const { data: row } = await createAdminClient()
    .from("team_members")
    .select("user_id, email, full_name, role")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (!row) return null;

  return { userId: row.user_id, email: row.email, fullName: row.full_name, role: row.role };
});

/** For pages: sends visitors who are not team members to /login. */
export async function requireMember(): Promise<Member> {
  const member = await getMember();
  if (!member) redirect("/login");
  return member;
}

export async function requireAdmin(): Promise<Member> {
  const member = await requireMember();
  if (member.role !== "admin") redirect("/");
  return member;
}

/** For server actions and route handlers: returns null instead of redirecting. */
export async function memberOrNull(role?: "admin") {
  const member = await getMember();
  if (!member) return null;
  if (role === "admin" && member.role !== "admin") return null;
  return member;
}
