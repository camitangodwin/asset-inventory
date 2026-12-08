import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type HostnameRule = {
  device_type: string;
  prefix: string;
  digits: number;
  next_number: number;
  next_hostname: string;
  used_count: number;
};

/**
 * What each device type will get next. Returns [] if the hostname_rules migration
 * hasn't been run yet, so the rest of the app keeps working.
 * Callers must check the user is a team member first (this uses the service role).
 */
export async function getHostnamePreview(): Promise<HostnameRule[]> {
  const { data, error } = await createAdminClient().rpc("hostname_preview");
  if (error || !Array.isArray(data)) return [];
  return (data as HostnameRule[]).map((r) => ({ ...r, used_count: Number(r.used_count) }));
}

/**
 * Reserves `count` hostnames for a device type and moves its counter forward (row-locked in
 * the database, so two people saving at once never get the same name).
 * Returns [] when the device type has no rule.
 */
export async function allocateHostnames(deviceType: string, count = 1): Promise<string[]> {
  if (count < 1) return [];
  const { data, error } = await createAdminClient().rpc("allocate_hostnames", {
    p_device_type: deviceType,
    p_count: count,
  });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown[])
    .map((v) => (typeof v === "string" ? v : (v as { allocate_hostnames?: string })?.allocate_hostnames))
    .filter((v): v is string => !!v);
}
