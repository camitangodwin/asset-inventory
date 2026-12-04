// Invites the first admin (or any admin) by email and adds them to team_members.
// Usage: node --env-file=.env.local scripts/create-admin.mjs someone@company.com "Full Name"
// Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SITE_URL in the env.
import { createClient } from "@supabase/supabase-js";

const [email, fullName = ""] = process.argv.slice(2);
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Usage: node --env-file=.env.local scripts/create-admin.mjs someone@company.com "Full Name"');
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://127.0.0.1:3000";
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const normalized = email.trim().toLowerCase();

const { data, error } = await admin.auth.admin.inviteUserByEmail(normalized, {
  redirectTo: `${site}/set-password`,
});
if (error) {
  console.error("Invite failed:", error.message);
  process.exit(1);
}

const { error: tmErr } = await admin
  .from("team_members")
  .upsert({ user_id: data.user.id, email: normalized, full_name: fullName, role: "admin" });
if (tmErr) {
  console.error("Could not add to team_members:", tmErr.message);
  process.exit(1);
}

console.log(`Invite sent. ${normalized} is an admin once they accept the email.`);
