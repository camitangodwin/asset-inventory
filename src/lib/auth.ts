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
  /** Set when an admin gave a temporary password; cleared once the user picks their own. */
  mustChangePassword: boolean;
};

/**
 * Verifies the session JWT (signature checked locally against Supabase's public signing key,
 * so no round-trip to the Auth server), then looks the user up in team_members.
 * The team_members lookup runs on every request, so removing someone takes effect immediately.
 */
export const getMember = cache(async (): Promise<Member | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  const { data: row } = await createAdminClient()
    .from("team_members")
    .select("user_id, email, full_name, role")
    .eq("user_id", claims.sub)
    .maybeSingle();
  if (!row) return null;

  return {
    userId: row.user_id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    mustChangePassword: (claims.app_metadata as { must_change_password?: boolean } | undefined)?.must_change_password === true,
  };
});

/** For pages: sends visitors who are not team members to /login, and temp-password users to /change-password. */
export async function requireMember(): Promise<Member> {
  const member = await getMember();
  if (!member) redirect("/login");
  if (member.mustChangePassword) redirect("/change-password");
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
  if (!member || member.mustChangePassword) return null;
  if (role === "admin" && member.role !== "admin") return null;
  return member;
}
