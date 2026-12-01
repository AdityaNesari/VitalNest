import { useEffect, useId, useRef } from 'react';
import type { ButtonHTMLAttributes, PropsWithChildren, ReactNode } from 'react';
import { ArrowDownTrayIcon, ArrowUpTrayIcon, CheckCircleIcon, ExclamationTriangleIcon, InformationCircleIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { Link } from 'react-router-dom';
import type { RangeStatus } from '../../domain/models.ts';
import { errorMessage, useApp } from '../../application/store.ts';
import { exportReports } from '../../infrastructure/pdf.ts';
import type { MedicalReport } from '../../domain/models.ts';
import { useState } from 'react';

export function Button({ children, variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost' }) {
  const styles = { primary: 'btn-primary', secondary: 'btn-secondary', danger: 'btn-danger', ghost: 'btn-ghost' };
  return <button className={`btn ${styles[variant]} ${className}`} {...props}>{children}</button>;
}

export function PageHeading({ eyebrow, title, description, children }: PropsWithChildren<{ eyebrow?: string; title: string; description: string }>) {
  return <div className="mb-7 flex flex-wrap items-end justify-between gap-5">
    <div>{eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}<h1 className="page-title">{title}</h1><p className="mt-2 text-sm text-muted">{description}</p></div>
    <div className="flex flex-wrap gap-3">{children}</div>
  </div>;
}

export function StatusBadge({ status, compact = false }: { status: RangeStatus; compact?: boolean }) {
  const label = { 'in-range': 'In range', high: 'Above range', low: 'Below range', unknown: 'No reference' }[status];
  const styles = { 'in-range': 'status-in-range', high: 'status-high', low: 'status-low', unknown: 'status-unknown' };
  return <span className={`status-badge ${styles[status]}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{compact && (status === 'low' || status === 'high') ? 'Review' : label}</span>;
}

export function EmptyState({ title = 'Your health story starts here', description = 'Add your first report to see your results and track changes over time.', action = true }: { title?: string; description?: string; action?: boolean }) {
  return <div className="panel flex flex-col items-center px-6 py-16 text-center">
    <div className="mb-5 rounded-2xl bg-brand-50 p-4 text-brand-600"><ArrowUpTrayIcon className="h-8 w-8" /></div>
    <h2 className="text-xl font-semibold">{title}</h2><p className="mt-2 max-w-md text-sm leading-6 text-muted">{description}</p>
    {action && <Link to="/upload" className="btn btn-primary mt-6"><ArrowUpTrayIcon className="h-4 w-4" />Add a report</Link>}
  </div>;
}

export function Loading() {
  return <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-muted" role="status"><span className="spinner" />Loading your health history...</div>;
}

export function Alert({ children, tone = 'warning' }: PropsWithChildren<{ tone?: 'warning' | 'error' | 'info' }>) {
  const styles = { warning: 'alert-warning', error: 'alert-error', info: 'alert-info' };
  return <div role={tone === 'error' ? 'alert' : 'status'} className={`alert ${styles[tone]}`}>
    {tone === 'info' ? <InformationCircleIcon className="mt-0.5 h-5 w-5 shrink-0" /> : <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0" />}
    <div>{children}</div>
  </div>;
}

export function Modal({ title, children, onClose }: PropsWithChildren<{ title: string; onClose: () => void }>) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} aria-labelledby={titleId} className="modal" onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="mb-5 flex items-center justify-between gap-4"><h2 id={titleId} className="text-xl font-semibold">{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close dialog"><XMarkIcon className="h-5 w-5" /></button></div>
    {children}
  </dialog>;
}

export function Toast() {
  const toast = useApp(state => state.toast);
  const notify = useApp(state => state.notify);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => notify(null), 6000);
    return () => clearTimeout(timer);
  }, [toast, notify]);
  if (!toast) return null;
  return <div className="toast" role="status"><CheckCircleIcon className="h-5 w-5 shrink-0 text-brand-500" /><p className="flex-1">{toast}</p><button aria-label="Dismiss notification" onClick={() => notify(null)}><XMarkIcon className="h-4 w-4" /></button></div>;
}

export function ExportButton({ reports, label = 'Export PDF' }: { reports: MedicalReport[]; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = useApp(state => state.mode === 'demo' ? 'Ava Morgan (demo)' : state.account?.name ?? 'Personal health history');
  const handleExport = async () => {
    setBusy(true); setError('');
    try { await exportReports(reports, name); }
    catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  };
  return <div><Button variant="secondary" disabled={!reports.length || busy} onClick={() => void handleExport()}><ArrowDownTrayIcon className="h-4 w-4" />{busy ? 'Preparing...' : label}</Button>{error && <p role="alert" className="mt-2 max-w-xs text-xs text-red-700">{error}</p>}</div>;
}

export function SectionTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-semibold">{title}</h2>{subtitle && <p className="mt-1 text-xs text-muted">{subtitle}</p>}</div>{action}</div>;
}
