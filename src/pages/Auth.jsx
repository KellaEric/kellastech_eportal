import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Card, ErrorBox, Field, useForm, useAction, useUi } from '../ui.jsx';

const Frame = ({ title, sub, children }) => <div className="auth-bg"><main className="auth-card"><img src="/logo.png" alt="KellasTech" /><h1>{title}</h1>{sub && <p className="sub">{sub}</p>}{children}</main></div>;

export function Login() {
  const { login, user } = useAuth(); const nav = useNavigate(); const loc = useLocation();
  const [setup, setSetup] = useState(null); useEffect(() => { api.get('/api/auth/setup').then(setSetup).catch(() => {}); }, []);
  const f = useForm({ login: '', password: '', mfa: '' }); const [err, setErr] = useState(null); const [needMfa, setNeedMfa] = useState(false); const { busy, run } = useAction();
  if (user) return <Navigate to={loc.state?.from || '/'} replace />;
  const submit = async (e) => {
    e.preventDefault(); setErr(null);
    try { await login(f.v.login, f.v.password, f.v.mfa); nav(loc.state?.from || '/', { replace: true }); }
    catch (x) { if (x.code === 'mfa_required') setNeedMfa(true); else setErr(x); }
  };
  return <Frame title="KellasTech Examination Portal" sub="Sign in with your portal account.">
    {setup?.needed && <p className="alert info">This portal has no administrator yet. <Link to="/setup">Run first-time setup</Link>.</p>}
    <form onSubmit={submit} noValidate><ErrorBox error={err} />
      <Field label="Username, email or student ID"><input type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required {...f.bind('login')} /></Field>
      <Field label="Password"><input type="password" autoComplete="current-password" required {...f.bind('password')} /></Field>
      {needMfa && <Field label="Authentication code" hint="6 digits from your authenticator app"><input inputMode="numeric" autoComplete="one-time-code" autoFocus {...f.bind('mfa')} /></Field>}
      <button className="btn" style={{ width: '100%' }} disabled={busy}>Sign in</button>
    </form>
    <p style={{ marginTop: 16 }} className="row"><Link to="/forgot">Forgot password?</Link><Link to="/register">Create a student account</Link></p>
  </Frame>;
}
export function Register() {
  const f = useForm({ full_name: '', email: '', student_number: '', password: '' }); const [err, setErr] = useState(null); const [done, setDone] = useState(null);
  const submit = async (e) => { e.preventDefault(); setErr(null); try { setDone((await api.post('/api/auth/register', { ...f.v, student_number: f.v.student_number || undefined })).message); } catch (x) { setErr(x); } };
  if (done) return <Frame title="Account created"><p className="alert info">{done}</p><Link to="/login">Back to sign in</Link></Frame>;
  return <Frame title="Create student account" sub="New accounts may need administrator approval before you can sign in.">
    <form onSubmit={submit}><ErrorBox error={err} />
      <Field label="Full name"><input required {...f.bind('full_name')} /></Field><Field label="Email"><input type="email" required {...f.bind('email')} /></Field>
      <Field label="Student ID (optional)"><input {...f.bind('student_number')} /></Field>
      <Field label="Password" hint="At least 10 characters, with a letter and a number."><input type="password" autoComplete="new-password" required {...f.bind('password')} /></Field>
      <button className="btn" style={{ width: '100%' }}>Create account</button></form><p style={{ marginTop: 14 }}><Link to="/login">Already registered? Sign in</Link></p></Frame>;
}
export function Forgot() {
  const f = useForm({ email: '' }); const [msg, setMsg] = useState(null); const [err, setErr] = useState(null);
  const submit = async (e) => { e.preventDefault(); setErr(null); try { setMsg((await api.post('/api/auth/forgot-password', f.v)).message); } catch (x) { setErr(x); } };
  return <Frame title="Reset password" sub="We will email a reset link if the account exists. If email is not set up at your institution, ask an administrator for a reset link.">
    <form onSubmit={submit}><ErrorBox error={err} />{msg && <p className="alert info">{msg}</p>}<Field label="Email"><input type="email" required {...f.bind('email')} /></Field><button className="btn" style={{ width: '100%' }}>Send reset link</button></form><p style={{ marginTop: 14 }}><Link to="/login">Back to sign in</Link></p></Frame>;
}
function SetPassword({ endpoint, title, sub }) {
  const [q] = useSearchParams(); const f = useForm({ password: '', again: '' }); const [err, setErr] = useState(null); const [ok, setOk] = useState(false);
  const submit = async (e) => { e.preventDefault(); setErr(null); if (f.v.password !== f.v.again) return setErr(new Error('The two passwords do not match.')); try { await api.post(endpoint, { token: q.get('token'), password: f.v.password }); setOk(true); } catch (x) { setErr(x); } };
  if (ok) return <Frame title="Password saved"><p className="alert info">You can now sign in.</p><Link className="btn" to="/login">Sign in</Link></Frame>;
  return <Frame title={title} sub={sub}><form onSubmit={submit}><ErrorBox error={err} />
    <Field label="New password" hint="At least 10 characters (12 for administrators), with a letter and a number."><input type="password" autoComplete="new-password" required {...f.bind('password')} /></Field>
    <Field label="Repeat password"><input type="password" autoComplete="new-password" required {...f.bind('again')} /></Field><button className="btn" style={{ width: '100%' }}>Save password</button></form></Frame>;
}
export const ResetPassword = () => <SetPassword endpoint="/api/auth/reset-password" title="Choose a new password" />;
export const AcceptInvite = () => <SetPassword endpoint="/api/auth/accept-invite" title="Welcome to KellasTech" sub="Set a password to activate your account." />;

export function MfaSetup() {
  const [info, setInfo] = useState(null); const f = useForm({ code: '' }); const { run, busy } = useAction(); const nav = useNavigate(); const { toast } = useUi();
  return <div className="stack" style={{ maxWidth: 560 }}><h1>Set up multi-factor authentication</h1>
    <div className="card stack"><p>Use an authenticator app (Google Authenticator, Microsoft Authenticator, Authy…). Add a new account with this key, then enter the 6-digit code.</p>
      {!info ? <button className="btn" disabled={busy} onClick={async () => setInfo(await run(() => api.post('/api/auth/mfa/setup')))}>Generate key</button> : <>
        <p>Key: <code>{info.secret}</code></p><p><small>Or open on your phone: {info.otpauth_url}</small></p>
        <Field label="Code from the app"><input inputMode="numeric" {...f.bind('code')} /></Field>
        <button className="btn" disabled={busy} onClick={async () => { if (await run(() => api.post('/api/auth/mfa/enable', { code: f.v.code }), 'MFA enabled.')) { toast('Sign in again to continue.'); window.location.assign('/login'); } }}>Enable</button></>}</div></div>;
}

// Signed-in user's own account: shows sign-in names and changes the password. Accounts on a temporary password land here first.
export function Account() {
  const { user, refresh } = useAuth(); const nav = useNavigate();
  const f = useForm({ current_password: '', password: '', confirm: '' }); const [err, setErr] = useState(null); const { busy, run } = useAction();
  const forced = user?.must_change_password;
  const submit = async (e) => {
    e.preventDefault(); setErr(null);
    if (f.v.password !== f.v.confirm) { setErr(new Error('The two new passwords do not match.')); return; }
    const ok = await run(() => api.post('/api/auth/change-password', { current_password: f.v.current_password, password: f.v.password }), 'Password changed.');
    if (ok) { f.setV({ current_password: '', password: '', confirm: '' }); await refresh(); if (forced) nav('/', { replace: true }); }
  };
  return <div style={{ maxWidth: 560 }}><h1>My account</h1>
    {forced && <p className="alert info" role="status">You signed in with a temporary password. Choose your own password to continue.</p>}
    <Card title="Sign-in details">
      <dl className="stack"><div><dt><b>Name</b></dt><dd>{user.full_name}</dd></div><div><dt><b>Email</b></dt><dd>{user.email}</dd></div>
        {user.username && <div><dt><b>Username</b></dt><dd>{user.username}</dd></div>}{user.student_number && <div><dt><b>Student ID</b></dt><dd>{user.student_number}</dd></div>}</dl>
      <p className="sub">You can sign in with any of these and your password.</p></Card>
    <Card title="Change password">
      <form onSubmit={submit} noValidate><ErrorBox error={err} />
        <Field label={forced ? 'Temporary password' : 'Current password'}><input type="password" autoComplete="current-password" required {...f.bind('current_password')} /></Field>
        <Field label="New password" hint="At least 10 characters (12 for administrators), with a letter and a number."><input type="password" autoComplete="new-password" required {...f.bind('password')} /></Field>
        <Field label="Confirm new password"><input type="password" autoComplete="new-password" required {...f.bind('confirm')} /></Field>
        <button className="btn" disabled={busy}>Save new password</button>
      </form></Card></div>;
}

// First-run setup: creates the first super administrator. Needs the setup code configured on the server.
export function Setup() {
  const nav = useNavigate(); const [state, setState] = useState(null); const [err, setErr] = useState(null); const { busy, run } = useAction();
  const f = useForm({ setup_token: '', full_name: '', email: '', username: 'admin', password: '', confirm: '' });
  useEffect(() => { api.get('/api/auth/setup').then(setState).catch(setErr); }, []);
  if (state && !state.needed) return <Navigate to="/login" replace />;
  const submit = async (e) => {
    e.preventDefault(); setErr(null);
    if (f.v.password !== f.v.confirm) { setErr(new Error('The two passwords do not match.')); return; }
    const { confirm: _c, ...body } = f.v;
    const r = await run(() => api.post('/api/auth/setup', body), 'Administrator created. Sign in now.');
    if (r) nav('/login', { replace: true });
  };
  return <Frame title="First-time setup" sub="Create the main administrator account. This page closes once it exists.">
    {state && !state.enabled && <p className="alert error">Setup is not enabled on this server (no setup code configured).</p>}
    <form onSubmit={submit} noValidate><ErrorBox error={err} />
      <Field label="Setup code" hint="The one-time code you were given with this portal."><input autoComplete="off" spellCheck={false} required {...f.bind('setup_token')} /></Field>
      <Field label="Full name"><input required {...f.bind('full_name')} /></Field>
      <Field label="Email"><input type="email" required {...f.bind('email')} /></Field>
      <Field label="Username"><input autoCapitalize="none" spellCheck={false} required {...f.bind('username')} /></Field>
      <Field label="Password" hint="At least 12 characters, with a letter and a number."><input type="password" autoComplete="new-password" required {...f.bind('password')} /></Field>
      <Field label="Confirm password"><input type="password" autoComplete="new-password" required {...f.bind('confirm')} /></Field>
      <button className="btn" style={{ width: '100%' }} disabled={busy}>Create administrator</button>
    </form><p style={{ marginTop: 14 }}><Link to="/login">Back to sign in</Link></p></Frame>;
}
