import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { getModels } from "@/lib/data";
import { getHostnamePreview } from "@/lib/hostnames";
import { PageHeader } from "@/components/ui";
import { HostnamePanel } from "@/components/hostname-panel";
import { ReceiveForm } from "./receive-form";

export const metadata: Metadata = { title: "Receive from invoice" };

export default async function ReceivePage() {
  const member = await requireMember();
  const [rules, models] = await Promise.all([getHostnamePreview(), getModels()]);
  return (
    <>
      <PageHeader
        title="Receive from invoice"
        subtitle="Upload the supplier invoice. Serial numbers are read from it, and each laptop or desktop gets the next hostname."
      />
      <div className="flex flex-col gap-4">
        <HostnamePanel rules={rules} isAdmin={member.role === "admin"} />
        <ReceiveForm
          rules={rules.map((r) => ({ device_type: r.device_type, prefix: r.prefix, digits: r.digits, next_number: r.next_number }))}
          models={models}
        />
      </div>
    </>
  );
}
