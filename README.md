# Asset Inventory

IT asset inventory for a small team: assets, who holds them, history, and a dashboard with filters.
It replaces the Excel tracker (same columns, and you can import your current sheet).

**Stack:** Next.js 16 (App Router) · Supabase (Postgres + Auth) · Vercel

## Features

- **Dashboard**: totals per status, count by model stacked by status (like the Excel "Laptop Count" pivot), status donut, assigned-by-department chart, and a model × status table. Filter by device, model, status and department. Every number links to the matching assets.
- **Assets**: search (tag, serial, computer name, model, person), filters, pagination, add/edit, assign / loan / return, and a full history of every unit.
- **People**: employees and their departments, what each person holds now, and what they held before.
- **Receive from invoice**: upload a supplier invoice (PDF with text, .xlsx/.xlsm, .csv or .txt). Serial numbers and models are read with plain text rules (no AI), shown in an editable review table, and only saved after someone clicks **Receive**. Scanned PDFs/photos have no text: paste the serials instead.
- **Hostname sequences**: each device type has a prefix and digit count (Laptop `SGSNGNBK0001`, Desktop `SGSNGWKS0001`, Desktop (Tiny) `SGSNGWKSTINY01`). The next free number is reserved in the database when an asset is saved, skipping any hostname already in Assets. Admins edit the rules in Settings. Needs `supabase/migrations/20261208000000_hostname_rules.sql` to be run once.
- **Import / Export**: upload .xlsx/.xlsm/.csv with the current sheet's headers (preview first, matched by Serial #). Export any filtered list to Excel.
- **Audit log** (admins): every change, sign-in (including failed ones) and export, with who, when, from which IP, and a before → after view of each edited field. Search by serial, hostname, name or email; filter by category, person and date. Entries cannot be edited or deleted, not even by the app. Deleted assets keep a full copy here. Needs `supabase/migrations/20261209000000_audit_logs.sql` to be run once.
- **Team access**: invite-only login. **Admins** manage the team, departments and imports. **Staff** manage assets and people.

Statuses: Assigned, IT Spare, Loaned, Vanilla, In Repair, Retired.

## Setup (hosted Supabase + Vercel)

### 1. Create the database tables

In the Supabase dashboard, open **SQL Editor** and run, in this order:

1. `supabase/migrations/20261204000000_init.sql`: tables and security rules (required).
2. `supabase/seed.sql`: **dummy** demo data, about 435 assets and 340 people (optional, good for a demo). Skip it if you will import real data.

### 2. Auth settings (Supabase dashboard → Authentication)

- **Sign In / Providers → Allow new users to sign up: OFF.** Only invited people can get in.
- **URL Configuration → Site URL:** your app URL (e.g. `https://your-app.vercel.app`). Add `http://localhost:3000/**` to Redirect URLs for local development.
- **Emails → Templates**: replace the link in these two templates so it works with the app:
  - **Invite user**: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/set-password`
  - **Reset password**: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/set-password`

  (Ready-made HTML is in `supabase/templates/`.)
- **Emails → SMTP:** Supabase's built-in email only sends to your own Supabase org members and only a few emails per hour. To invite the IT team, set up custom SMTP (e.g. Resend, free tier).
- **Rate limits:** the defaults are fine for an internal team. Login and reset attempts are limited by Supabase Auth.

### 3. Environment variables

Copy `.env.example` to `.env.local` and fill in from **Project Settings → API**:

| Variable | Where |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key (**server only, never share or commit**) |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` locally, your Vercel URL in production |

### 4. Create the first admin

1. Supabase → **Authentication → Users → Add user → Create new user**. Enter email and password, and tick **Auto Confirm User**.
2. In the **SQL Editor**, make that user an admin:

```sql
insert into public.team_members (user_id, email, full_name, role)
select id, lower(email), 'Your Name', 'admin' from auth.users where lower(email) = lower('you@company.com');
```

After that, add everyone else from **Settings → Add a team member** inside the app. No SQL and no email setup needed:

- **Set temporary password** (default): type or generate a password, then give it to the person. They must choose their own password the first time they sign in.
- **Send invite email**: needs custom SMTP in Supabase.
- Someone already created in Supabase Authentication? Add them with the same email and the account is linked.
- Admins can **Reset password** for any member. Everyone can change their own password and name under **My account** (click your name in the sidebar).

### 5. Run locally

```bash
npm run dev
```

Open http://localhost:3000.

### 6. Deploy to Vercel

1. Push the repo to GitHub and import it in Vercel.
2. Add the same 4 environment variables in Vercel (with `NEXT_PUBLIC_SITE_URL` set to the Vercel URL).
3. Update **Site URL** in Supabase to the Vercel URL.

## How security works

- Every page, server action and the export route checks the signed-in user **on the server** (session cookie → Supabase user → `team_members` row → role).
- Row Level Security is on for every table. Signed-in team members can **read**. Nobody can write from the browser. All changes go through server actions that use the service role key after the checks above.
- The audit log is append-only: a database trigger blocks every update and delete, and only admins can read it.
- Public signup is off. People get access only by invite, and removing someone deletes their login.
- Uploads: .xlsx/.csv only, up to 5 MB, file signature checked. Exported cells are protected against formula injection.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Production build |
| `node scripts/generate-seed.mjs` | Regenerate `supabase/seed.sql` (dummy data) |
| `node --env-file=.env.local scripts/create-admin.mjs email "Name"` | Invite an admin |

## Roadmap ideas

- Phase 2: software licenses and accessories, warranty / end-of-life alerts by email
- Phase 3: ticketing linked to assets and people, sign-in with Microsoft (Active Directory / Entra ID)
