# Deployment (Vercel + Supabase)

## Quick path (what KellasTech's project uses)
1. In Vercel, add the **Supabase** integration to the project. It supplies `POSTGRES_URL`, `SUPABASE_URL` and the service key; the portal reads them as-is (no `DATABASE_URL` needed).
2. Project → Environment Variables: `FILE_SIGNING_SECRET` (48 random chars), `CRON_SECRET`, `SETUP_TOKEN` (one-time code), `AUTO_MIGRATE=true`. Do **not** set `NODE_ENV` (Vercel handles it; setting it breaks the build). `APP_ORIGIN`/`PUBLIC_URL` are optional on Vercel — the site's own addresses are detected.
3. Deploy (push to the linked GitHub repo). The first request creates all tables, locks them away from Supabase's public REST API (row-level security), and seeds roles, permissions and assessment types. The private file bucket is created on the first upload.
4. Open `/setup`, enter the setup code and create the super administrator. Then create instructors in Users & roles. You may delete `SETUP_TOKEN` afterwards.

## Manual path

Nothing here has been run against a real Supabase project or a Vercel deployment; the steps are written from the code and verified pieces (PostgreSQL 16 via `pg`, migrations, CLI scripts, built SPA served by Express). Treat the first deploy as a staging exercise.

## 1. Supabase
1. Create a **separate project for the portal** (do not reuse the marketing-site database; keep production, staging and test data apart).
2. Database → Connection string → **Transaction pooler** URL → `DATABASE_URL` (use `DATABASE_SSL=verify` + `DATABASE_CA` when you can; `require` encrypts without verifying the certificate).
3. Storage → create a **private** bucket named `kellastech-private`. Project Settings → API Keys → copy a **secret key** (`sb_secret_…`) into Vercel as `SUPABASE_SECRET_KEY` (the older `SUPABASE_SERVICE_ROLE_KEY` name also works). Server-side only — never commit it.
4. Row-level security: the API connects with a privileged role and enforces authorisation itself. Enable RLS on all tables with *no* policies so that the public PostgREST/anon key cannot read them (`alter table … enable row level security;` for every table).

## 2. Vercel
1. Import the repo. Framework: Vite (auto). `vercel.json` already routes `/api/*` to `api/index.js`, sets security headers and includes the SQL migrations in the function bundle.
2. Environment variables (Production): everything marked *required* in `.env.example` — `NODE_ENV=production`, `DATABASE_URL`, `APP_ORIGIN`, `PUBLIC_URL`, `FILE_SIGNING_SECRET`, `CRON_SECRET`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`. Generate secrets with `openssl rand -base64 48`. If any are missing the API answers 503 "Service is not ready" and the function log lists exactly which.
3. Run migrations as a deploy/CI step: `DATABASE_URL=… npm run migrate` (the API refuses to start if migrations are pending, because `AUTO_MIGRATE=false`).
4. Create the first admin: `DATABASE_URL=… npm run admin:create -- --email … --name … --username …`. Then sign in and create staff from Users & roles (temporary passwords, or bulk create for students).
5. **Cron:** `vercel.json` ships a *daily* sweep (works on the Hobby plan). Correctness does not depend on it (overdue attempts are finalised on access), but a frequent sweep keeps dashboards/lifecycles tidy: on a Pro plan change the schedule to `* * * * *`. Vercel sends `Authorization: Bearer $CRON_SECRET` automatically.
6. Upload limit: Vercel request bodies are capped (~4.5 MB), hence `MAX_UPLOAD_MB=4`.

## 3. Link from the main site
Add a normal link from kellastech.vercel.app to the portal URL. Single sign-on with the main site is **not** implemented (its auth/database was not accessible for inspection); portal accounts are separate.

## 4. Operations
* **Backups:** enable Supabase daily backups (paid plans) and additionally schedule `pg_dump "$DATABASE_URL" -Fc -f kt-$(date +%F).dump` to storage you control. Back up the storage bucket as well (answer uploads).
* **Restore:** create an empty database, `pg_restore --no-owner -d "$NEW_URL" kt-….dump`, point `DATABASE_URL` at it, run `npm run migrate` (no-op if current). Test a restore before you need it.
* **Health:** Admin → System health (overdue-unfinalised attempts should be 0 shortly after deadlines).
* **Email:** without `RESEND_API_KEY`, invitations/resets are queued in `outbox`; admins hand over one-time links from Users → "Reset / invite link". The Resend integration is implemented but unverified.
* **Dependencies:** run `npm audit` and keep Node ≥ 20.
* **Before term:** run a rehearsal exam with ~30 concurrent test students on staging; check function logs and Supabase connection limits (pool size `DB_POOL_MAX`, per function instance).
