import { Link } from 'react-router-dom';
import { BeakerIcon, ChevronRightIcon, DocumentTextIcon, HeartIcon } from '@heroicons/react/24/outline';
import type { MedicalReport } from '../../domain/models.ts';
import { formatDate, reportStatus } from '../../domain/health.ts';
import { StatusBadge } from './ui.tsx';

export function ReportIcon({ category }: { category: string }) {
  const Icon = category === 'Blood work' ? BeakerIcon : category === 'General' ? HeartIcon : DocumentTextIcon;
  return <span className={`report-icon ${category === 'Thyroid' ? 'bg-[#f0ecfa] text-[#9981bc]' : category === 'General' ? 'bg-[#fdf0e3] text-[#c19a62]' : 'bg-[#edf5f2] text-[#5b9885]'}`}><Icon className="h-[19px] w-[19px]" /></span>;
}

export function ReportTable({ reports }: { reports: MedicalReport[] }) {
  return <div className="overflow-x-auto"><table className="report-table"><thead><tr><th>Report name</th><th>Test date</th><th>Results</th><th>Status</th><th><span className="sr-only">Open report</span></th></tr></thead><tbody>
    {reports.map(report => {
      const count = report.observations.length + (report.qualitativeResults?.length ?? 0);
      return <tr key={report.id}><td><Link to={`/reports/${report.id}`} className="group flex items-center gap-3"><ReportIcon category={report.category} /><div><span className="font-medium text-ink group-hover:text-brand-600">{report.title}</span><span className="mt-1 block text-[10px] text-muted">{report.laboratory || report.category}</span></div></Link></td><td className="whitespace-nowrap text-muted">{formatDate(report.date)}</td><td className="whitespace-nowrap text-muted">{count} {count === 1 ? 'test' : 'tests'}</td><td><StatusBadge status={reportStatus(report)} compact /></td><td><Link to={`/reports/${report.id}`} className="icon-btn" aria-label={`View ${report.title}`}><ChevronRightIcon className="h-4 w-4" /></Link></td></tr>;
    })}
  </tbody></table></div>;
}
