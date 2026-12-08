export const STATUSES = ["assigned", "it_spare", "loaned", "vanilla", "in_repair", "retired"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  assigned: "Assigned",
  it_spare: "IT Spare",
  loaned: "Loaned",
  vanilla: "Vanilla",
  in_repair: "In Repair",
  retired: "Retired",
};

/** Colors match the team's existing Excel chart (Assigned navy, IT Spare orange, Loaned green, Vanilla light blue). */
export const STATUS_COLOR: Record<Status, string> = {
  assigned: "#1f4e79",
  it_spare: "#ed7d31",
  loaned: "#2e7d32",
  vanilla: "#29a3df",
  in_repair: "#b45309",
  retired: "#8a8f98",
};

export const STATUS_BADGE: Record<Status, string> = {
  assigned: "bg-[#1f4e79]/10 text-[#1f4e79] dark:bg-[#5b9bd5]/20 dark:text-[#9cc3e8]",
  it_spare: "bg-[#ed7d31]/12 text-[#b4561a] dark:text-[#f4a671]",
  loaned: "bg-[#2e7d32]/10 text-[#2e7d32] dark:text-[#81c784]",
  vanilla: "bg-[#29a3df]/12 text-[#1a7fb0] dark:text-[#7cc8ee]",
  in_repair: "bg-amber-500/12 text-amber-800 dark:text-amber-300",
  retired: "bg-zinc-500/12 text-zinc-600 dark:text-zinc-400",
};

export const DEVICE_TYPES = [
  "Laptop",
  "Desktop",
  "Desktop (Tiny)",
  "Monitor",
  "Camera",
  "Docking Station",
  "Phone",
  "Tablet",
  "Headset",
  "Printer",
  "Network",
  "Other",
] as const;

/** Statuses that require a person. */
export const HELD_STATUSES: Status[] = ["assigned", "loaned"];

export const PAGE_SIZE = 50;

/** Server components render once per request, so reading the clock here is fine. */
export function requestTime() {
  return Date.now();
}
