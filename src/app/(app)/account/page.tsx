import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { Card, CardTitle, PageHeader } from "@/components/ui";
import { ChangePasswordForm } from "@/components/change-password-form";
import { NameForm } from "./name-form";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const member = await requireMember();
  return (
    <>
      <PageHeader title="My account" subtitle={`${member.email} · ${member.role === "admin" ? "Admin" : "Staff"}`} />
      <div className="grid max-w-4xl gap-5 lg:grid-cols-2">
        <Card className="h-fit p-4">
          <CardTitle title="Profile" hint="Shown in the sidebar and in asset history" />
          <NameForm defaultName={member.fullName} />
        </Card>
        <Card className="p-4">
          <CardTitle title="Change password" hint="You'll stay signed in on this device" />
          <ChangePasswordForm from="account" />
        </Card>
      </div>
    </>
  );
}
