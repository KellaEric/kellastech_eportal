# KellasTech Examination Portal

Secure examination and assessment platform for KellasTech: courses → offerings → enrolments → assessments → questions → timed attempts → grades → released results.
It extends the original browser-only *Lab Portal* (Python Laboratory Exam), whose exam content and grading rules are preserved (see `data/legacy-python-lab-questions.json`).

**Status (honest summary):** built and tested locally; **not deployed**. See `docs/TEST-REPORT.md` for exactly what was run, and `docs/KNOWN-LIMITATIONS.md` for what is not done or not verified.

## What changed from the original project
The original app kept accounts, answers, hidden test patterns, grading and results in the browser (localStorage), so anyone could read or alter them, and its README published the administrator password. That design cannot meet the security requirements, so the grading and storage moved to a server:

| Layer | Stack |
|---|---|
| Frontend | React 18 + Vite + React Router (same stack and branding as before) |
| API | Node 20+/Express (`server/`), deployed on Vercel as one function (`api/index.js`) or stand-alone (`npm start`) |
| Database | PostgreSQL (Supabase in production). Embedded PGlite (real Postgres in WASM) for local dev and tests |
| Files | Private storage (Supabase Storage bucket, or local disk off-Vercel) + signed, expiring, user-bound links |

> **Security notice:** the old README contained a real admin password, and its hash lived in the shipped JavaScript. Treat that password as compromised everywhere it was ever used, and purge it from git history if the repo was ever pushed. This version has no default accounts.

## Quick start (local, no database needed)
```bash
npm install
cp .env.example .env        # optional for local dev
npm run seed:dev            # DEV ONLY demo users; prints a random password once
npm run dev                 # API :3001 + web :5173
npm test                    # 84 tests (API on embedded Postgres + UI integration)
```
Real PostgreSQL: set `DATABASE_URL`, run `npm run migrate`. To run the API tests on a real server: `TEST_DATABASE_URL=postgresql://user:pw@localhost/postgres npm run test:api`.

## What's new in 2.1 (accounts & deployment)
* **Sign in with a username, email or student ID.** Admins can give any account a username; student IDs work as sign-in names too.
* **Admin-created accounts with temporary passwords.** Admin → Users & roles → *Create an account* gives staff or students a one-time password (no email set-up needed). They must choose their own password at first sign-in. *Temporary password* on any user row resets a forgotten password the same way.
* **Bulk create** a whole cohort by pasting spreadsheet rows; download the new passwords as CSV.
* **My account** page for everyone: see sign-in names, change password.
* **Practice** assessment type (untimed, unlimited attempts, full feedback by default) alongside quizzes, tests, exams and assignments.
* **Vercel config fixed:** `.env.example` no longer contains keys and now lists every variable the server needs; Supabase's new `SUPABASE_SECRET_KEY` (sb_secret_…) is accepted, and Supabase Storage is selected automatically.

> **Rotate your Supabase secret key.** An earlier `.env.example` committed a real `sb_secret_…` key. Revoke it in Supabase → Project Settings → API Keys, create a new one, and put the new one only in Vercel's environment variables.

## First administrator (production)
On Vercel: open `/setup` on the live site and enter the one-time `SETUP_TOKEN` (see docs/DEPLOYMENT.md, quick path). Elsewhere:
```bash
npm run admin:create -- --email you@kellastech.example --name "Your Name" --username yourname   # hidden password prompt, 12+ chars
```
Then sign in and enable MFA (`REQUIRE_MFA_FOR_PRIVILEGED=true` forces it).

## Load the courses
`npm run catalogue:import -- --file data/catalogue.json --verified` (dry run) → add `--apply`. See `docs/COURSE-IMPORT.md`: the live catalogue could not be read from the build environment, so **no courses are pre-loaded as verified**.

## Load the original Python Lab Exam
`npm run seed:legacy-python -- --course "Python Programming" --by instructor@example.com` creates the 5 approved questions (40 marks) and a draft assessment.

## Documents
`docs/AUDIT-AND-ARCHITECTURE.md` · `docs/DEPLOYMENT.md` · `docs/USER-GUIDES.md` · `docs/SECURITY.md` · `docs/COURSE-IMPORT.md` · `docs/TROUBLESHOOTING.md` · `docs/KNOWN-LIMITATIONS.md` · `docs/TEST-REPORT.md`
