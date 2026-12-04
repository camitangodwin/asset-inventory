// Sets a new password for an existing user. You type the password in the terminal (hidden);
// it goes straight to Supabase and is never saved anywhere.
// Usage: node --env-file=.env.local scripts/set-password.mjs someone@company.com
import { createClient } from "@supabase/supabase-js";

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!email) {
  console.error("Usage: node --env-file=.env.local scripts/set-password.mjs someone@company.com");
  process.exit(1);
}

function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (ch) => {
      if (ch === "\r" || ch === "\n") {
        stdin.setRawMode?.(false);
        stdin.pause();
        stdin.off("data", onData);
        process.stdout.write("\n");
        resolve(value);
      } else if (ch === "\u0003") {
        process.exit(1);
      } else if (ch === "\u0008" || ch === "\u007f") {
        value = value.slice(0, -1);
      } else {
        value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 });
if (error) {
  console.error("Could not list users:", error.message);
  process.exit(1);
}
const user = data.users.find((u) => u.email?.toLowerCase() === email);
if (!user) {
  console.error("No user with that email.");
  process.exit(1);
}

const password = await askHidden("New password (min 10 chars): ");
const confirm = await askHidden("Type it again: ");
if (password.length < 10) {
  console.error("Too short.");
  process.exit(1);
}
if (password !== confirm) {
  console.error("Passwords do not match.");
  process.exit(1);
}

const { error: upErr } = await db.auth.admin.updateUserById(user.id, { password, email_confirm: true });
if (upErr) {
  console.error("Failed:", upErr.message);
  process.exit(1);
}
console.log("Password updated. You can sign in now.");
process.exit(0);
