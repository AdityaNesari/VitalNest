import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRightIcon, CheckCircleIcon, HeartIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import { errorMessage, useApp } from '../../application/store.ts';
import { authRepository, isConfigured } from '../../composition.ts';
import { Logo } from '../components/Layout.tsx';
import { Alert, Button } from '../components/ui.tsx';
import { hasOAuthCallbackError } from '../../infrastructure/google-auth.ts';

export default function Auth() {
  const { pathname, search, hash } = useLocation();
  const kind = pathname === '/signup' ? 'signup' : pathname === '/forgot-password' ? 'forgot' : pathname === '/reset-password' ? 'reset' : 'login';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const mode = useApp(state => state.mode);
  const account = useApp(state => state.account);
  const initError = useApp(state => state.error);
  const navigate = useNavigate();
  useEffect(() => {
    if (kind === 'login' && hasOAuthCallbackError(search, hash)) {
      setError('Google sign-in could not be completed. Please try again or sign in with email and password.');
      navigate('/login', { replace: true });
    }
  }, [kind, search, hash, navigate]);
  if (account && mode === 'account' && kind !== 'reset') return <Navigate to="/" replace />;
  const signInWithGoogle = async () => {
    setError(''); setMessage(''); setBusy(true);
    try { await authRepository.signInWithGoogle(); }
    catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setMessage(''); setBusy(true);
    try {
      if (!isConfigured) throw new Error('Account features need Supabase. Follow the README to connect your project, or explore the demo.');
      if (kind === 'signup') {
        if (!name.trim()) throw new Error('Please enter your name.');
        if (password !== confirmPassword) throw new Error('The passwords do not match.');
        const signedIn = await authRepository.signUp(name.trim(), email.trim(), password);
        if (signedIn) navigate('/');
        else setMessage('Check your email for a confirmation link. After confirming your address, you can sign in.');
      } else if (kind === 'forgot') {
        await authRepository.resetPassword(email.trim());
        setMessage('If an account exists for this address, a password reset link is on its way. Check your email.');
      } else if (kind === 'reset') {
        if (password !== confirmPassword) throw new Error('The passwords do not match.');
        await authRepository.changePassword(password);
        useApp.getState().notify('Your password has been updated.');
        navigate('/');
      } else {
        await authRepository.signIn(email.trim(), password);
        if (useApp.getState().mode === 'demo') useApp.getState().leaveDemo();
        navigate('/');
      }
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  };
  const titles = { login: 'A little more peace of mind.', signup: 'A healthier story starts here.', forgot: 'Let’s get you back in.', reset: 'A fresh start.' };
  const subtitles = { login: 'Sign in to your personal health space.', signup: 'Create a private home for your health history.', forgot: 'We’ll send a link to reset your password.', reset: 'Choose a new password for your account.' };
  return <div className="min-h-screen bg-[#f7f9f8] lg:grid lg:grid-cols-2">
    <div className="flex min-h-screen flex-col px-6 py-8 sm:px-14 xl:px-24"><Logo /><div className="mx-auto my-auto w-full max-w-[400px] py-12"><p className="eyebrow mb-3">{kind === 'signup' ? 'MAKE YOURSELF AT HOME' : 'YOUR HEALTH SPACE'}</p><h1 className="text-[30px] font-semibold leading-tight tracking-[-1px]">{titles[kind]}</h1><p className="mb-7 mt-3 text-sm text-muted">{subtitles[kind]}</p>
      {!isConfigured && <div className="mb-5"><Alert tone="info">You&apos;re viewing a development build. Connect Supabase to enable accounts. The demo is ready to explore.</Alert></div>}
      {(error || initError) && <div className="mb-5"><Alert tone="error">{error || initError}</Alert></div>}
      {message && <div className="mb-5 flex gap-2 rounded-xl bg-brand-50 p-4 text-sm leading-6 text-brand-700" role="status"><CheckCircleIcon className="mt-0.5 h-5 w-5 shrink-0" />{message}</div>}
      <form className="space-y-5" onSubmit={event => void submit(event)}>
        {kind === 'signup' && <label className="field-label">Your name<input className="input" value={name} onChange={event => setName(event.target.value)} placeholder="Your full name" maxLength={100} autoComplete="name" required /></label>}
        {kind !== 'reset' && <label className="field-label">Email address<input className="input" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" required /></label>}
        {kind !== 'forgot' && <label className="field-label">{kind === 'reset' ? 'New password' : 'Password'}<input className="input" type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder={kind === 'login' ? 'Enter your password' : 'At least 4 characters'} minLength={kind === 'login' ? 1 : 4} autoComplete={kind === 'login' ? 'current-password' : 'new-password'} required /></label>}
        {(kind === 'signup' || kind === 'reset') && <label className="field-label">Confirm password<input className="input" type="password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} autoComplete="new-password" placeholder="Enter your password again" required /></label>}
        {kind === 'login' && <div className="text-right"><Link to="/forgot-password" className="text-xs font-medium text-brand-600">Forgot password?</Link></div>}
        <Button className="w-full justify-center" type="submit" disabled={busy || !isConfigured}>{busy ? 'Please wait...' : { login: 'Sign in', signup: 'Create account', forgot: 'Send reset link', reset: 'Update password' }[kind]}<ArrowRightIcon className="h-4 w-4" /></Button>
      </form>
      {kind === 'login' && <><div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-widest text-muted"><span className="h-px flex-1 bg-[#e1e8e2]" />Or<span className="h-px flex-1 bg-[#e1e8e2]" /></div><Button type="button" variant="secondary" className="w-full justify-center bg-white" disabled={busy || !isConfigured} onClick={() => void signInWithGoogle()}>Sign in with Google</Button></>}
      <div className="mt-6 text-center text-xs text-muted">{kind === 'login' ? <>New to VitalNest? <Link to="/signup" className="font-semibold text-brand-600">Create an account</Link></> : <Link to="/login" className="font-semibold text-brand-600">Back to sign in</Link>}</div>
      <div className="my-6 flex items-center gap-3 text-[10px] uppercase tracking-widest text-muted"><span className="h-px flex-1 bg-[#e1e8e2]" />Just looking around?<span className="h-px flex-1 bg-[#e1e8e2]" /></div><Button variant="secondary" className="w-full justify-center bg-white" onClick={() => { useApp.getState().enterDemo(); navigate('/'); }}>Explore the demo <ArrowRightIcon className="h-4 w-4" /></Button>
    </div><p className="flex items-center justify-center gap-2 text-[10px] text-muted"><ShieldCheckIcon className="h-4 w-4" />Your health data, always yours.</p></div>
    <div className="auth-art hidden flex-col items-center justify-center p-16 lg:flex"><div className="relative z-10 max-w-md text-center"><div className="mx-auto mb-10 flex h-28 w-28 items-center justify-center rounded-[32px] border border-white/60 bg-white/40 text-brand-600 shadow-card"><HeartIcon className="h-14 w-14" strokeWidth="1" /></div><h2 className="text-4xl font-medium leading-tight tracking-tight">Your health is a journey.<br /><span className="text-brand-600">Let&apos;s see it clearly.</span></h2><p className="mx-auto mt-6 max-w-xs text-sm leading-7 text-[#789282]">Every report, every result, every small change. A thoughtful space to understand your health over time.</p><div className="mt-10 flex justify-center gap-6 text-[10px] text-[#6c8c75]"><span>Private by design</span><span>Made for you</span><span>Clarity, not clutter</span></div></div></div>
  </div>;
}
