import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeftIcon, ArrowTrendingUpIcon, BuildingOffice2Icon, CalendarDaysIcon, PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline';
import { errorMessage, useApp } from '../../application/store.ts';
import { formatDate, metricKey, rangeStatus, reportStatus } from '../../domain/health.ts';
import { Alert, Button, EmptyState, ExportButton, Loading, Modal, StatusBadge } from '../components/ui.tsx';
import { ReportIcon } from '../components/ReportTable.tsx';

export default function ReportDetail() {
  const { id } = useParams();
  const { reports, loading, remove } = useApp();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const report = reports.find(item => item.id === id);
  if (loading) return <Loading />;
  if (!report) return <><Link to="/reports" className="text-link mb-6"><ArrowLeftIcon className="h-4 w-4" />Back to reports</Link><EmptyState title="Report not found" description="This report may have been deleted, or it belongs to a different account." action={false} /></>;
  const deleteReport = async () => {
    setBusy(true); setError('');
    try { await remove(report.id); navigate('/reports'); }
    catch (error) { setError(errorMessage(error)); setBusy(false); }
  };
  return <>
    <Link to="/reports" className="text-link mb-6"><ArrowLeftIcon className="h-4 w-4" />Back to reports</Link>
    <section className="panel mb-6 p-6 sm:p-8"><div className="flex flex-wrap items-start justify-between gap-5"><div className="flex items-start gap-4"><ReportIcon category={report.category} /><div><p className="eyebrow mb-2">{report.category}</p><h1 className="text-2xl font-semibold tracking-tight">{report.title}</h1><div className="mt-4 flex flex-wrap gap-4 text-xs text-muted"><span className="inline-flex items-center gap-1.5"><CalendarDaysIcon className="h-4 w-4" />{formatDate(report.date)}</span><span className="inline-flex items-center gap-1.5"><BuildingOffice2Icon className="h-4 w-4" />{report.laboratory || 'Laboratory not specified'}</span>{report.specimen && <span>Specimen: {report.specimen}</span>}</div></div></div><div className="flex flex-wrap gap-2"><Link to={`/reports/${report.id}/edit`} className="btn btn-secondary"><PencilSquareIcon className="h-4 w-4" />Edit report</Link><ExportButton reports={[report]} /><Button variant="ghost" onClick={() => setConfirm(true)} aria-label="Delete report"><TrashIcon className="h-4 w-4 text-red-600" /></Button></div></div><div className="mt-6 flex items-center gap-3 border-t border-[#edf1ee] pt-5"><StatusBadge status={reportStatus(report)} compact /><span className="text-xs text-muted">{report.observations.length + (report.qualitativeResults?.length ?? 0)} recorded test results</span></div></section>
    <section className="panel overflow-hidden"><div className="border-b border-[#edf1ee] px-6 py-5"><h2 className="font-semibold">Test results</h2><p className="mt-1 text-xs text-muted">Values and reference ranges reviewed before saving.</p></div><div className="overflow-x-auto"><table className="report-table"><thead><tr><th>Test name</th><th>Result</th><th>Reference range</th><th>Method</th><th>Status</th><th>History</th></tr></thead><tbody>{report.observations.map(item => <tr key={item.id}><td className="font-medium">{item.name}</td><td className="whitespace-nowrap"><strong className="text-base font-semibold">{item.value}</strong> <span className="text-[10px] text-muted">{item.unit}</span></td><td className="whitespace-nowrap text-muted">{item.referenceLow === null && item.referenceHigh === null ? 'Not provided' : `${item.referenceLow ?? '—'} - ${item.referenceHigh ?? '—'} ${item.unit}`}</td><td>{item.method || '—'}</td><td><StatusBadge status={rangeStatus(item)} /></td><td><Link to={`/trends?metric=${encodeURIComponent(metricKey(item))}`} className="text-link"><ArrowTrendingUpIcon className="h-4 w-4" /><span className="sr-only">View {item.name} trends</span></Link></td></tr>)}{(report.qualitativeResults ?? []).map(item => <tr key={item.id}><td className="font-medium">{item.name}</td><td>{item.value}</td><td>—</td><td>{item.method || '—'}</td><td>Not interpreted</td><td>—</td></tr>)}</tbody></table></div></section>
    {report.notes && <section className="panel mt-5 p-6"><h2 className="mb-3 text-sm font-semibold">Your notes</h2><p className="whitespace-pre-wrap text-sm leading-7 text-muted">{report.notes}</p></section>}
    <p className="mt-5 text-xs leading-6 text-muted">Range flags are informational, not medical advice. Reference limits apply only as provided by the lab. Consult your clinician to interpret results.</p>
    {confirm && <Modal title="Delete this report?" onClose={() => { if (!busy) setConfirm(false); }}><p className="text-sm leading-6 text-muted">This permanently removes &ldquo;{report.title}&rdquo; and its results. This cannot be undone.</p>{error && <div className="mt-4"><Alert tone="error">{error}</Alert></div>}<div className="mt-6 flex justify-end gap-3"><Button variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>Keep report</Button><Button variant="danger" disabled={busy} onClick={() => void deleteReport()}>{busy ? 'Deleting...' : 'Delete permanently'}</Button></div></Modal>}
  </>;
}
