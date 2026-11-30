const bool = (v, d) => (v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));
export function loadConfig(env = process.env) {
  const onVercel = !!env.VERCEL;
  const prod = env.NODE_ENV === 'production' || (onVercel && env.NODE_ENV !== 'test');
  // On Vercel the site's own addresses are known from system variables, so APP_ORIGIN is optional there.
  const vercelOrigins = [env.VERCEL_PROJECT_PRODUCTION_URL, env.VERCEL_BRANCH_URL, env.VERCEL_URL].filter(Boolean).map((h) => `https://${h}`);
  const origins = [...new Set([...(env.APP_ORIGIN || '').split(',').map((x) => x.trim().replace(/\/$/, '')).filter(Boolean), ...vercelOrigins])];
  const cfg = {
    prod,
    appOrigin: origins[0] || (prod ? '' : 'http://localhost:5173'),
    appOrigins: origins.length ? origins : (prod ? [] : ['http://localhost:5173']),
    // The Vercel ↔ Supabase integration provides POSTGRES_URL (pooled); DATABASE_URL wins when both are set.
    databaseUrl: env.DATABASE_URL || env.POSTGRES_URL || '',
    setupToken: env.SETUP_TOKEN || '',
    pgliteDir: env.PGLITE_DIR !== undefined ? env.PGLITE_DIR : (prod ? '' : '.data/pglite'),   // '' = in-memory
    sessionIdleMinutes: Number(env.SESSION_IDLE_MINUTES || 120),
    sessionMaxHours: Number(env.SESSION_MAX_HOURS || 12),
    cookieSecure: bool(env.COOKIE_SECURE, prod),
    selfRegistration: ['off', 'approval', 'open'].includes(env.SELF_REGISTRATION) ? env.SELF_REGISTRATION : 'approval',
    requireMfaForPrivileged: bool(env.REQUIRE_MFA_FOR_PRIVILEGED, false),
    saveGraceSeconds: Number(env.EXAM_SAVE_GRACE_SECONDS || 10),
    maxUploadMb: Number(env.MAX_UPLOAD_MB || 4),
    // Supabase's newer "secret" keys (sb_secret_…) are accepted under either name.
    supabaseUrl: env.SUPABASE_URL || '', supabaseKey: env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || '', supabaseBucket: env.SUPABASE_BUCKET || 'kellastech-private',
    uploadDir: env.UPLOAD_DIR || '.data/uploads',
    fileSecret: env.FILE_SIGNING_SECRET || '',
    cronSecret: env.CRON_SECRET || '',
    resendKey: env.RESEND_API_KEY || '', mailFrom: env.MAIL_FROM || 'KellasTech <no-reply@kellastech.example>',
    exposeDevTokens: bool(env.EXPOSE_DEV_TOKENS, false) && !prod,
    allowSelfApproval: bool(env.QUESTION_SELF_APPROVAL, true),
    autoMigrate: bool(env.AUTO_MIGRATE, !prod),   // production: run `npm run migrate`, or set AUTO_MIGRATE=true to migrate on first request
    publicUrl: env.PUBLIC_URL || origins[0] || 'http://localhost:5173'
  };
  // Storage: explicit STORAGE_DRIVER wins; otherwise use Supabase Storage whenever its URL and server key are configured.
  cfg.storage = env.STORAGE_DRIVER || (cfg.supabaseUrl && cfg.supabaseKey ? 'supabase' : 'local');
  const problems = [];
  if (cfg.storage === 'supabase' && (!cfg.supabaseUrl || !cfg.supabaseKey)) problems.push('STORAGE_DRIVER=supabase needs SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY).');
  if (prod) {
    if (!cfg.databaseUrl) problems.push('DATABASE_URL (or POSTGRES_URL from the Supabase integration) is required in production.');
    if (cfg.fileSecret.length < 32) problems.push('FILE_SIGNING_SECRET (32+ chars) is required in production.');
    if (!cfg.appOrigin) problems.push('APP_ORIGIN is required in production (CSRF/origin check).');
    if (!cfg.cronSecret) problems.push('CRON_SECRET is required in production (expired-attempt sweeper).');
    if (cfg.storage === 'local') problems.push('STORAGE_DRIVER=local is not durable on Vercel. Use STORAGE_DRIVER=supabase.');
  }
  if (!cfg.fileSecret) cfg.fileSecret = 'dev-only-' + Math.random().toString(36).slice(2).padEnd(24, 'x');
  cfg.problems = problems;
  return cfg;
}
