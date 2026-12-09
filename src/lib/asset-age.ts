/** Device age (from purchase date) and warranty state. Shared by server pages and client components. */

const DAY = 86_400_000;
export const WARRANTY_SOON_DAYS = 90;

export const AGE_BUCKETS = [
  { key: "lt1", label: "Under 1 year", min: 0, max: 1 },
  { key: "1to2", label: "1–2 years", min: 1, max: 2 },
  { key: "2to3", label: "2–3 years", min: 2, max: 3 },
  { key: "3to4", label: "3–4 years", min: 3, max: 4 },
  { key: "4plus", label: "4+ years", min: 4, max: null },
  { key: "unknown", label: "No purchase date", min: null, max: null },
] as const;
export type AgeKey = (typeof AGE_BUCKETS)[number]["key"];

export const WARRANTY_STATES = [
  { key: "active", label: "In warranty", color: "var(--success)" },
  { key: "expiring", label: `Expires ≤ ${WARRANTY_SOON_DAYS} days`, color: "var(--accent)" },
  { key: "expired", label: "Expired", color: "var(--danger)" },
  { key: "none", label: "No warranty date", color: "var(--border-strong)" },
] as const;
export type WarrantyKey = (typeof WARRANTY_STATES)[number]["key"];

const parse = (d: string) => new Date(`${d}T00:00:00Z`).getTime();
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Today's date minus n whole years, as YYYY-MM-DD. */
export function yearsAgo(n: number, now: number) {
  const d = new Date(now);
  d.setUTCFullYear(d.getUTCFullYear() - n);
  return iso(d.getTime());
}

export function ageBucket(purchase: string | null, now: number): AgeKey {
  if (!purchase) return "unknown";
  const years = (now - parse(purchase)) / (365.25 * DAY);
  if (years < 1) return "lt1";
  if (years < 2) return "1to2";
  if (years < 3) return "2to3";
  if (years < 4) return "3to4";
  return "4plus";
}

/** "2y 3m", "8m", "New" — or null without a purchase date. */
export function formatAge(purchase: string | null, now: number): string | null {
  if (!purchase) return null;
  const p = new Date(parse(purchase));
  const n = new Date(now);
  let months = (n.getUTCFullYear() - p.getUTCFullYear()) * 12 + (n.getUTCMonth() - p.getUTCMonth());
  if (n.getUTCDate() < p.getUTCDate()) months--;
  if (months < 0) return "Not yet";
  if (months === 0) return "New";
  const y = Math.floor(months / 12);
  const m = months % 12;
  return y ? (m ? `${y}y ${m}m` : `${y}y`) : `${m}m`;
}

export function warrantyState(end: string | null, now: number): WarrantyKey {
  if (!end) return "none";
  const t = parse(end);
  const today = parse(iso(now));
  if (t < today) return "expired";
  if (t <= today + WARRANTY_SOON_DAYS * DAY) return "expiring";
  return "active";
}

/** Date bounds for filtering in the database. */
export function ageRange(key: AgeKey, now: number): { after?: string; onOrBefore?: string; missing?: true } {
  const b = AGE_BUCKETS.find((x) => x.key === key)!;
  if (b.key === "unknown") return { missing: true };
  return {
    // purchase_date > (today - max years) and <= (today - min years)
    after: b.max !== null ? yearsAgo(b.max, now) : undefined,
    onOrBefore: b.min ? yearsAgo(b.min, now) : undefined,
  };
}

export function warrantyRange(key: WarrantyKey, now: number): { before?: string; from?: string; to?: string; after?: string; missing?: true } {
  const today = iso(now);
  const soon = iso(parse(today) + WARRANTY_SOON_DAYS * DAY);
  if (key === "none") return { missing: true };
  if (key === "expired") return { before: today };
  if (key === "expiring") return { from: today, to: soon };
  return { after: soon };
}
