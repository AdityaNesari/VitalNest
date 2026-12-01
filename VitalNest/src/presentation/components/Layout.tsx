import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ArrowLeftStartOnRectangleIcon, ArrowRightIcon, ArrowUpTrayIcon, Bars3Icon, ChartBarIcon, ChartPieIcon, ChevronDownIcon, DocumentTextIcon, HeartIcon, MagnifyingGlassIcon, QuestionMarkCircleIcon, ShieldCheckIcon, Squares2X2Icon, UserCircleIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { errorMessage, useApp } from '../../application/store.ts';
import { authRepository } from '../../composition.ts';
import { Alert, Toast } from './ui.tsx';

const navigation = [
  { to: '/', label: 'Overview', icon: Squares2X2Icon, end: true },
  { to: '/reports', label: 'My reports', icon: DocumentTextIcon, end: false },
  { to: '/trends', label: 'Health trends', icon: ChartBarIcon, end: false },
  { to: '/upload', label: 'Add a report', icon: ArrowUpTrayIcon, end: false },
];

export function Logo() {
  return <Link to="/" className="flex items-center gap-2.5" aria-label="VitalNest home"><span className="logo-icon"><svg viewBox="0 0 32 32" fill="none" className="h-7 w-7"><path d="M4 17h7l3-9 5 17 3-8h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span><span className="text-[23px] font-semibold tracking-[-1px]">vital<span className="text-brand-600">nest</span><span className="ml-0.5 text-brand-500">.</span></span></Link>;
}

export function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [authError, setAuthError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeMenuRef = useRef<HTMLButtonElement>(null);
  const mode = useApp(state => state.mode);
  const account = useApp(state => state.account);
  const reports = useApp(state => state.reports);
  const error = useApp(state => state.error);
  const load = useApp(state => state.load);
  const navigate = useNavigate();
  const name = mode === 'demo' ? 'Ava Morgan' : account?.name || 'Your account';
  const initials = name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase();
  useEffect(() => {
    if (!mobileOpen) return;
    closeMenuRef.current?.focus();
    const menuButton = menuButtonRef.current;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => { window.removeEventListener('keydown', closeOnEscape); menuButton?.focus(); };
  }, [mobileOpen]);
  const signOut = async () => {
    setAuthError(''); setSigningOut(true);
    try {
      if (mode === 'demo') useApp.getState().leaveDemo();
      else await authRepository.signOut();
      navigate('/login');
    } catch (error) { setAuthError(errorMessage(error)); }
    finally { setSigningOut(false); }
  };
  return <div className="min-h-screen bg-[#f7f9f8]">
    {mobileOpen && <button className="fixed inset-0 z-30 bg-ink/30 lg:hidden" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <aside id="main-sidebar" className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="flex items-center justify-between px-7 pb-10 pt-9"><Logo /><button ref={closeMenuRef} className="icon-btn lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><XMarkIcon className="h-5 w-5" /></button></div>
      <div className="px-7"><p className="eyebrow mb-4 text-[10px] text-[#9ba7a3]">YOUR HEALTH SPACE</p></div>
      <nav className="space-y-1.5 px-4" aria-label="Main navigation">
        {navigation.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-item ${isActive ? 'nav-active' : ''}`}><Icon className="h-[19px] w-[19px]" /><span>{label}</span>{to === '/reports' && <span className="ml-auto rounded-md bg-black/[.035] px-2 py-0.5 text-[10px]">{reports.length}</span>}</NavLink>)}
      </nav>
      <div className="mx-7 my-7 border-t border-[#edf0ee]" />
      <p className="eyebrow mb-4 px-7 text-[10px] text-[#9ba7a3]">PERSONAL</p>
      <nav className="space-y-1.5 px-4" aria-label="Account navigation">
        <NavLink to="/settings" onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-item ${isActive ? 'nav-active' : ''}`}><UserCircleIcon className="h-[19px] w-[19px]" />My account</NavLink>
        <Link to="/settings#privacy" onClick={() => setMobileOpen(false)} className="nav-item"><QuestionMarkCircleIcon className="h-[19px] w-[19px]" />Help & privacy</Link>
      </nav>
      <div className="mt-auto px-5 pb-5 pt-10">
        <div className="sidebar-note"><div className="mb-3 inline-flex rounded-full bg-white/70 p-2 text-brand-600"><HeartIcon className="h-5 w-5" /></div><h3 className="text-sm font-semibold">Small steps. Better health.</h3><p className="mt-2 text-xs leading-5 text-[#6e8b7b]">Every report is a step toward understanding you.</p><Link to="/trends" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-brand-700">See your journey <ArrowRightIcon className="h-3.5 w-3.5" /></Link></div>
        <div className="mt-5 flex items-center gap-2.5 px-2 text-[10px] text-[#87958f]"><ShieldCheckIcon className="h-4 w-4 text-brand-500" />Your health data, always yours.</div>
      </div>
    </aside>
    <div className="lg:ml-[244px]">
      <header className="app-header">
        <button ref={menuButtonRef} className="icon-btn mr-3 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation" aria-controls="main-sidebar" aria-expanded={mobileOpen}><Bars3Icon className="h-6 w-6" /></button>
        <div className="hidden items-center gap-2 text-xs text-muted md:flex"><ChartPieIcon className="h-4 w-4" /><span>Your personal health companion</span></div>
        <form className="header-search md:ml-auto" onSubmit={event => { event.preventDefault(); navigate(`/reports?q=${encodeURIComponent(search)}`); setSearch(''); }}><MagnifyingGlassIcon className="h-4 w-4 text-[#94a29d]" /><input value={search} onChange={event => setSearch(event.target.value)} aria-label="Search reports" placeholder="Search reports..." /></form>
        <span className="mx-5 hidden h-7 border-l border-[#e5eae7] sm:block" />
        <Link to="/settings" className="flex shrink-0 items-center gap-2.5" aria-label="Open your account"><span className="avatar">{initials}</span><span className="hidden text-left sm:block"><span className="block text-xs font-semibold">{name}</span><span className="mt-0.5 block text-[10px] text-muted">{mode === 'demo' ? 'Demo account' : 'Personal account'}</span></span><ChevronDownIcon className="ml-1 hidden h-3 w-3 text-muted sm:block" /></Link>
        <button type="button" disabled={signingOut} onClick={() => void signOut()} className="ml-3 inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-brand-700 hover:bg-brand-50" aria-label={mode === 'demo' ? 'Leave demo' : 'Sign out'}><ArrowLeftStartOnRectangleIcon className="h-5 w-5" /><span className="hidden sm:inline">{mode === 'demo' ? 'Leave demo' : 'Sign out'}</span></button>
      </header>
      {mode === 'demo' && <div className="demo-banner"><span><span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-brand-500" /><strong className="font-semibold">Demo workspace</strong><span className="hidden sm:inline"> · Fictional data. Changes reset on refresh.</span></span><button onClick={() => { if (account) useApp.getState().leaveDemo(); else navigate('/signup'); }} className="inline-flex items-center gap-1.5 font-semibold">{account ? 'Return to account' : 'Create your account'}<ArrowRightIcon className="h-3.5 w-3.5" /></button></div>}
      <main id="main-content" className="mx-auto max-w-[1536px] px-5 py-7 sm:px-8 xl:px-10 xl:py-8">
        {authError && <div className="mb-5"><Alert tone="error">{authError}</Alert></div>}
        {error && <div className="mb-5"><Alert tone="error"><p>{error}</p><button className="mt-2 font-semibold underline" onClick={() => void load()}>Try loading again</button></Alert></div>}
        <Outlet />
        <footer className="mt-9 flex flex-wrap items-center justify-between gap-3 border-t border-[#e6ece8] pb-1 pt-5 text-[10px] text-[#8a9791]"><p>Made for a clearer picture of your health.</p><div className="flex items-center gap-4"><span className="flex items-center gap-1.5"><ShieldCheckIcon className="h-3.5 w-3.5" />Private by design</span><button disabled={signingOut} onClick={() => void signOut()} className="inline-flex items-center gap-1 hover:text-brand-600"><ArrowLeftStartOnRectangleIcon className="h-3.5 w-3.5" />{mode === 'demo' ? 'Leave demo' : 'Sign out'}</button></div></footer>
      </main>
    </div>
    <Toast />
  </div>;
}
