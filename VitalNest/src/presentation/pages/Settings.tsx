import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowDownTrayIcon, CheckCircleIcon, LockClosedIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import { errorMessage, useApp } from '../../application/store.ts';
import { authRepository, isConfigured } from '../../composition.ts';
import { Alert, Button, ExportButton, PageHeading } from '../components/ui.tsx';
import { Link } from 'react-router-dom';
import { ProfileForm } from '../components/ProfileForm.tsx';
import { downloadReportExport } from '../../infrastructure/json-export.ts';

export default function Settings() {
  const { account, mode, reports, notify } = useApp();
  const [name, setName] = useState(account?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [exportError, setExportError] = useState('');
  const { hash } = useLocation();
  const privacyRef = useRef<HTMLElement>(null);
  useEffect(() => { if (hash === '#privacy') privacyRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [hash]);
  const saveName = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (!name.trim()) throw new Error('Please enter your name.');
      await authRepository.updateName(name.trim());
      notify('Your profile has been updated.');
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  };
  const resetPassword = async () => {
    if (!account) return;
    setBusy(true); setError('');
    try { await authRepository.resetPassword(account.email); notify('Check your email for a password reset link.'); }
    catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  };
  const exportJson = () => {
    setExportError('');
    try { downloadReportExport(reports); }
    catch (error) { setExportError(errorMessage(error)); }
  };
  return <>
    <PageHeading eyebrow="PERSONAL, BY DESIGN" title="Your space. Your settings." description="A few details that make your health space yours." />
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,1fr)]">
      <div className="space-y-6">
        <section className="panel p-6"><h2 className="mb-5 font-semibold">Personal account</h2>{error && <div className="mb-5"><Alert tone="error">{error}</Alert></div>}{mode === 'demo' ? <><div className="mb-5"><Alert tone="info">You&apos;re exploring a demo with fictional records. This is not a real patient account. Added reports and changes are kept only in memory and disappear when you refresh.</Alert></div><Link to="/signup" className="btn btn-primary">Create your own account</Link>{!isConfigured && <p className="mt-4 text-xs leading-6 text-muted">To enable accounts, connect your Supabase project using the setup instructions included with the app.</p>}</> : <form onSubmit={event => void saveName(event)} className="space-y-5"><label className="field-label">Full name<input className="input" value={name} onChange={event => setName(event.target.value)} maxLength={100} required autoComplete="name" /></label><label className="field-label">Email<input className="input bg-[#f7f9f7]" value={account?.email ?? ''} readOnly /><span className="font-normal text-muted">Your email is managed through Supabase Auth.</span></label><div className="flex flex-wrap gap-3"><Button type="submit" disabled={busy}>{busy ? 'Please wait...' : 'Save changes'}</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => void resetPassword()}>Reset password by email</Button></div></form>}</section>
        {(mode === 'demo' || account) && <ProfileForm key={`${mode}:${account?.id ?? ''}`} demo={mode === 'demo'} accountId={mode === 'demo' ? 'demo' : account?.id ?? ''} />}
        <section className="panel p-6"><div className="mb-4 flex items-center gap-2"><ArrowDownTrayIcon className="h-5 w-5 text-brand-500" /><h2 className="font-semibold">Take your history with you</h2></div><p className="mb-5 text-sm leading-7 text-muted">Download your reports as a PDF or machine-readable JSON. JSON contains report data, not your personal profile or original files; this app cannot import it yet. Exports contain sensitive health information; store and share them carefully.</p>{exportError && <div className="mb-4"><Alert tone="error">{exportError}</Alert></div>}<div className="flex flex-wrap gap-3"><ExportButton reports={reports} label="Export all reports" /><Button variant="secondary" disabled={!reports.length} onClick={exportJson}><ArrowDownTrayIcon className="h-4 w-4" />Export reports JSON</Button></div></section>
        <section id="privacy" ref={privacyRef} className="panel scroll-mt-24 p-6"><div className="mb-5 flex items-center gap-2"><ShieldCheckIcon className="h-5 w-5 text-brand-500" /><h2 className="font-semibold">A clear view of your privacy</h2></div><div className="space-y-5 text-xs leading-6 text-muted">
          <div><h3 className="mb-1 font-semibold text-ink">What happens to my report file?</h3><p>Images and PDFs are processed in memory on your device using PDF.js and Tesseract.js. The original file is not uploaded to Supabase, sent to an AI service, or saved by this app. OCR engine and English language files are downloaded from public CDNs; those requests do not include your report. Close or leave the review page to release the temporary file and text. Your original photo or PDF remains wherever you saved it on your device.</p></div>
          <div><h3 className="mb-1 font-semibold text-ink">What is stored?</h3><p>In a connected account, your reviewed report details and any optional personal information you provide are stored. No original file or raw OCR text is included. Demo records stay in memory only.</p></div>
          <div><h3 className="mb-1 font-semibold text-ink">Who can see my history?</h3><p>Database row-level security limits account access to your own reports. Project administrators still have database access. Your sign-in session is stored in this browser by Supabase Auth, so sign out on shared devices.</p></div>
          <div><h3 className="mb-1 font-semibold text-ink">How do I remove a report?</h3><p>Open it from My reports and use the delete button. Deletion is permanent in the application, though database backups may retain it according to your hosting provider&apos;s policy. For account deletion or backup retention, contact the project administrator.</p></div>
          <div><h3 className="mb-1 font-semibold text-ink">Can I rely on OCR or the range flags?</h3><p>No. OCR can omit or misread information, especially handwriting and complex tables. Review every field. Range flags are comparisons with your saved laboratory limits, not clinical advice. This app is not a medical device or an emergency service.</p></div>
        </div></section>
      </div>
      <aside className="rounded-2xl border border-[#dfe9df] bg-[#edf4ed] p-7"><LockClosedIcon className="mb-5 h-8 w-8 text-[#6a9478]" /><h2 className="text-xl font-medium">Built around<br />your peace of mind.</h2><p className="my-4 text-xs leading-6 text-[#7b917f]">Your health story deserves a thoughtful home, not another folder of forgotten photos.</p><ul className="space-y-3">{['No report image storage', 'Review before anything is saved', 'Per-account database access', 'Your history, exportable anytime'].map(text => <li key={text} className="flex items-center gap-2 text-[11px] text-[#5f7c67]"><CheckCircleIcon className="h-4 w-4 shrink-0" />{text}</li>)}</ul></aside>
    </div>
  </>;
}
