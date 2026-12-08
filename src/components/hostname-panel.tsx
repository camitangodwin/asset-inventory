import Link from "next/link";
import type { HostnameRule } from "@/lib/hostnames";
import { Card, CardTitle } from "@/components/ui";

/** "Next hostname sequence": what each device type gets next. */
export function HostnamePanel({ rules, isAdmin }: { rules: HostnameRule[]; isAdmin: boolean }) {
  return (
    <Card className="p-4">
      <CardTitle
        title="Next hostname sequence"
        hint="Auto-assigned when you add or receive a device"
        actions={
          isAdmin ? (
            <Link href="/settings#hostnames" className="text-[12px] font-medium text-primary hover:underline">
              Edit rules
            </Link>
          ) : null
        }
      />
      {rules.length === 0 ? (
        <p className="text-[13px] text-muted">
          Hostname rules aren&apos;t set up yet. An admin needs to run the <code className="font-mono">hostname_rules</code> SQL in Supabase.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-3">
          {rules.map((r) => (
            <li key={r.device_type} className="rounded-md border border-border bg-surface-2/60 px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[12px] font-medium text-muted">{r.device_type}</span>
                <span className="text-[11px] text-muted tabular-nums">{r.used_count} in use</span>
              </div>
              <div className="mt-0.5 font-mono text-[15px] font-semibold tracking-tight text-text">{r.next_hostname}</div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
