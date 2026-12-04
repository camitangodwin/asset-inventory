import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { ChangePasswordForm } from "@/components/change-password-form";
import { AuthShell } from "../auth-shell";
import { signOut } from "../actions";

export const metadata: Metadata = { title: "Choose your password" };

export default async function ChangePasswordPage() {
  const member = await getMember();
  if (!member) redirect("/login");
  if (!member.mustChangePassword) redirect("/account");

  return (
    <AuthShell title="Choose your own password" subtitle={`Signed in as ${member.email}. Replace the temporary password an admin gave you.`}>
      <ChangePasswordForm from="forced" currentLabel="Temporary password" />
      <form action={signOut} className="mt-4 text-center">
        <button type="submit" className="text-[13px] text-muted hover:text-primary">
          Sign out
        </button>
      </form>
    </AuthShell>
  );
}
