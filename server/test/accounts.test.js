// Accounts: usernames, admin-issued temporary passwords, bulk creation, forced password change, practice category, Supabase key alias.
import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { makeWorld, PW } from './helpers.js';
import { loadConfig } from '../config.js';
import { temporaryPassword } from '../routes/admin.js';
import { passwordProblem } from '../lib/password.js';

let w;
beforeAll(async () => { w = await makeWorld(); });

const signIn = async (login, password) => {
  const agent = request.agent(w.app);
  const r = await agent.post('/api/auth/login').send({ login, password });
  const csrf = r.body.csrf;
  const m = (k) => (url, body) => { const q = agent[k](url).set('X-CSRF-Token', csrf || ''); return body === undefined ? q : q.send(body); };
  return { r, get: (u) => agent.get(u), post: m('post') };
};

describe('accounts', () => {
  it('temporary passwords always satisfy the password policy, even for administrators', () => {
    for (let i = 0; i < 200; i++) expect(passwordProblem(temporaryPassword(), { privileged: true })).toBeNull();
  });

  it('admin creates an instructor with a username + temporary password; they must change it before using the portal', async () => {
    const admin = await w.login('admin');
    const c = await admin.post('/api/users', { email: 'nana@test.kellastech.example', full_name: 'Nana Mensah', role_key: 'instructor', username: 'Nana.Mensah', password_mode: 'temporary' });
    expect(c.status).toBe(201);
    expect(c.body.user).toMatchObject({ username: 'nana.mensah', status: 'active', must_change_password: true });
    expect(c.body.setup_link).toBeNull();
    const temp = c.body.temporary_password; expect(temp).toHaveLength(14);

    const s = await signIn('NANA.MENSAH', temp);                     // username, case-insensitive
    expect(s.r.status).toBe(200); expect(s.r.body.user.must_change_password).toBe(true);
    expect((await s.get('/api/courses')).body.error.code).toBe('password_change_required');
    expect((await s.get('/api/auth/me')).status).toBe(200);          // still allowed
    expect((await s.post('/api/auth/change-password', { current_password: temp, password: temp })).status).toBe(400);   // must differ
    expect((await s.post('/api/auth/change-password', { current_password: temp, password: 'Brand-new-pass-42' })).status).toBe(200);
    expect((await s.get('/api/courses')).status).toBe(200);
    expect((await signIn('nana.mensah', temp)).r.status).toBe(401);  // old temporary password no longer works
    expect((await signIn('nana@test.kellastech.example', 'Brand-new-pass-42')).r.status).toBe(200);
  });

  it('students can sign in with their student ID; the old `email` field still works', async () => {
    expect((await signIn('kt-001', PW)).r.status).toBe(200);
    expect((await request(w.app).post('/api/auth/login').send({ email: w.users.s2.email, password: PW })).status).toBe(200);
    expect((await signIn('kt-001', 'wrong-password-1')).r.body.error.message).toMatch(/incorrect/i);
  });

  it('usernames cannot collide with another account\'s email, username or student ID', async () => {
    const admin = await w.login('admin');
    const dup = await admin.post('/api/users', { email: 'other@test.kellastech.example', full_name: 'Copy Cat', role_key: 'student', username: 'kt-002', password_mode: 'temporary' });
    expect(dup.status).toBe(409);
    expect((await admin.post('/api/users', { email: 'x@test.kellastech.example', full_name: 'Bad Name', role_key: 'student', username: 'a b' })).status).toBe(400);
    expect((await admin.patch(`/api/users/${w.users.s3.id}`, { username: 'nana.mensah' })).status).toBe(409);
    const ok = await admin.patch(`/api/users/${w.users.s3.id}`, { username: 'stu.three' });
    expect(ok.status).toBe(200); expect(ok.body.user.username).toBe('stu.three');
  });

  it('bulk-creates a cohort; bad rows fail on their own; admins cannot bulk-create administrators', async () => {
    const admin = await w.login('admin');
    const r = await admin.post('/api/users/bulk', { role_key: 'student', password_mode: 'temporary', users: [
      { full_name: 'Ama Owusu', email: 'ama@test.kellastech.example', username: 'ama.owusu', student_number: 'KT-100' },
      { full_name: 'Kofi Boateng', email: 'kofi@test.kellastech.example', student_number: 'KT-101' },
      { full_name: 'Duplicate', email: 'dupe@test.kellastech.example', student_number: 'KT-100' },
      { full_name: 'No Email' }
    ] });
    expect(r.status).toBe(201); expect(r.body.created).toBe(2); expect(r.body.failed).toBe(2);
    expect(r.body.results[2].error).toMatch(/already used/); expect(r.body.results[3].error).toMatch(/email/);
    const ama = r.body.results[0];
    expect((await signIn('ama.owusu', ama.temporary_password)).r.status).toBe(200);
    expect((await signIn('KT-101', r.body.results[1].temporary_password)).r.status).toBe(200);
    const asAdmin = await admin.post('/api/users/bulk', { role_key: 'admin', users: [{ full_name: 'Sneaky', email: 'sneaky@test.kellastech.example' }] });
    expect(asAdmin.body.created).toBe(0); expect(asAdmin.body.results[0].error).toMatch(/super administrator/);
  });

  it('admin can reset a user to a new temporary password; their sessions end', async () => {
    const before = await signIn('kt-003', PW); expect((await before.get('/api/me/courses')).status).toBe(200);
    const admin = await w.login('admin');
    const r = await admin.post(`/api/users/${w.users.s3.id}/temporary-password`); expect(r.status).toBe(200);
    expect((await before.get('/api/me/courses')).status).toBe(401);
    expect((await signIn('kt-003', PW)).r.status).toBe(401);
    const after = await signIn('stu.three', r.body.temporary_password);
    expect(after.r.body.user.must_change_password).toBe(true);
    const i = await w.login('inst'); expect((await i.post(`/api/users/${w.users.s3.id}/temporary-password`)).status).toBe(403);
  });

  it('ships a Practice assessment type', async () => {
    const s = await w.login('inst');
    const cats = (await s.get('/api/categories')).body.rows;
    expect(cats.find((c) => c.key === 'practice')).toMatchObject({ enabled: true, timed_by_default: false });
  });
});

describe('production configuration', () => {
  const base = { NODE_ENV: 'production', DATABASE_URL: 'postgresql://x', FILE_SIGNING_SECRET: 'x'.repeat(40), APP_ORIGIN: 'https://p.example', CRON_SECRET: 'c' };
  it('accepts Supabase\'s new secret key name and picks Supabase storage automatically', () => {
    const c = loadConfig({ ...base, SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test' });
    expect(c.storage).toBe('supabase'); expect(c.supabaseKey).toBe('sb_secret_test'); expect(c.problems).toEqual([]);
  });
  it('refuses to start in production without durable storage', () => {
    expect(loadConfig(base).problems.join(' ')).toMatch(/not durable/);
  });
});

describe('Vercel + Supabase integration settings', () => {
  const vercel = { VERCEL: '1', VERCEL_PROJECT_PRODUCTION_URL: 'portal.vercel.app', VERCEL_URL: 'portal-abc.vercel.app', POSTGRES_URL: 'postgres://u:p@h:6543/postgres?sslmode=require&supa=base-pooler.x', SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k', FILE_SIGNING_SECRET: 'x'.repeat(40), CRON_SECRET: 'c' };
  it('runs in production mode on Vercel using the integration POSTGRES_URL and the site origins', () => {
    const c = loadConfig(vercel);
    expect(c.prod).toBe(true); expect(c.problems).toEqual([]);
    expect(c.databaseUrl).toMatch(/^postgres:\/\//); expect(c.appOrigins).toEqual(['https://portal.vercel.app', 'https://portal-abc.vercel.app']);
    expect(c.publicUrl).toBe('https://portal.vercel.app'); expect(c.storage).toBe('supabase');
  });
  it('still lists what is missing', () => {
    expect(loadConfig({ VERCEL: '1' }).problems.join(' ')).toMatch(/POSTGRES_URL.*FILE_SIGNING_SECRET.*CRON_SECRET/s);
  });
});

describe('first-run setup', () => {
  const CODE = 'test-setup-code-123', GOOD = 'Example-admin-pass-77';
  it('creates the first super admin once, only with the setup code', async () => {
    const w2 = await makeWorld({ env: { SETUP_TOKEN: CODE } });
    await w2.db.query("delete from users where role_key='super_admin'");
    expect((await request(w2.app).get('/api/auth/setup')).body).toEqual({ needed: true, enabled: true });
    const body = { setup_token: 'wrong', email: 'owner@test.kellastech.example', full_name: 'Portal Owner', username: 'admin', password: GOOD };
    expect((await request(w2.app).post('/api/auth/setup').send(body)).status).toBe(403);
    expect((await request(w2.app).post('/api/auth/setup').send({ ...body, setup_token: CODE, password: 'Short-pw-1' })).body.error.message).toMatch(/12 characters/);
    expect((await request(w2.app).post('/api/auth/setup').send({ ...body, setup_token: CODE })).status).toBe(201);
    expect((await request(w2.app).post('/api/auth/login').send({ login: 'admin', password: GOOD })).body.user.role_key).toBe('super_admin');
    expect((await request(w2.app).get('/api/auth/setup')).body.needed).toBe(false);
    expect((await request(w2.app).post('/api/auth/setup').send({ ...body, setup_token: CODE, username: 'admin2', email: 'x@test.kellastech.example' })).status).toBe(403);
  });
  it('is disabled when no setup code is configured', async () => {
    const r = await request(w.app).post('/api/auth/setup').send({ setup_token: 'x', email: 'a@test.kellastech.example', full_name: 'Nope', username: 'nope', password: GOOD });
    expect(r.status).toBe(403);
  });
  it('locks portal tables away from the Supabase REST API (row-level security on every table)', async () => {
    const open = (await w.db.query("select tablename from pg_tables where schemaname=current_schema() and not rowsecurity")).rows;
    expect(open).toEqual([]);
  });
});
