import { requireMember } from "@/lib/auth";
import { Sidebar } from "./sidebar";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const member = await requireMember();
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar member={{ fullName: member.fullName, email: member.email, role: member.role }} />
      <main className="min-w-0 flex-1 px-4 py-5 md:px-7 md:py-6">
        <div className="mx-auto max-w-[1440px]">{children}</div>
      </main>
    </div>
  );
}
