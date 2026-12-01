import { useSearchParams, Link } from 'react-router-dom';
import { AdjustmentsHorizontalIcon, MagnifyingGlassIcon, PlusIcon } from '@heroicons/react/24/outline';
import { useApp } from '../../application/store.ts';
import { reportCategories } from '../../domain/models.ts';
import { filterReports, sortReports } from '../../domain/health.ts';
import { EmptyState, ExportButton, Loading, PageHeading } from '../components/ui.tsx';
import { ReportTable } from '../components/ReportTable.tsx';

export default function Reports() {
  const { reports, loading } = useApp();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const status = params.get('status') ?? '';
  const sort = params.get('sort') ?? 'newest';
  const test = params.get('test') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const testNames = new Map<string, string>();
  for (const report of reports) for (const item of [...report.observations, ...(report.qualitativeResults ?? [])]) {
    const name = item.name.trim();
    const key = name.toLowerCase();
    if (name && !testNames.has(key)) testNames.set(key, name);
  }
  const setFilter = (key: string, value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });
  let filtered = filterReports(sortReports(reports), { query, category, status, test, from, to });
  if (sort === 'oldest') filtered = filtered.reverse();
  if (loading && !reports.length) return <Loading />;
  return <>
    <PageHeading eyebrow="YOUR HEALTH LIBRARY" title="Every report. One place." description="An organized history, so nothing gets lost along the way."><ExportButton reports={filtered} label="Export results" /><Link to="/upload" className="btn btn-primary"><PlusIcon className="h-4 w-4" />Add report</Link></PageHeading>
    <div className="panel mb-5 flex flex-wrap items-center gap-3 p-4"><div className="relative min-w-[180px] flex-1"><MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" /><input className="input pl-9" placeholder="Search reports, labs, or tests" aria-label="Filter reports" value={query} onChange={event => setFilter('q', event.target.value)} /></div><AdjustmentsHorizontalIcon className="hidden h-4 w-4 text-muted sm:block" /><select className="input w-auto" aria-label="Report category" value={category} onChange={event => setFilter('category', event.target.value)}><option value="">All categories</option>{reportCategories.map(item => <option key={item}>{item}</option>)}</select><select className="input w-auto" aria-label="Range status" value={status} onChange={event => setFilter('status', event.target.value)}><option value="">All statuses</option><option value="in-range">In range</option><option value="review">Needs review</option><option value="unknown">No reference</option></select><select className="input w-auto" aria-label="Sort reports" value={sort} onChange={event => setFilter('sort', event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></div>
    <div className="panel mb-5 flex flex-wrap items-end gap-3 p-4"><label className="field-label min-w-[180px] flex-1">Test type<select className="input" value={test} onChange={event => setFilter('test', event.target.value)}><option value="">All tests</option>{[...testNames].sort((a, b) => a[1].localeCompare(b[1])).map(([key, name]) => <option value={key} key={key}>{name}</option>)}</select></label><label className="field-label">From date<input className="input" type="date" value={from} onChange={event => setFilter('from', event.target.value)} /></label><label className="field-label">To date<input className="input" type="date" value={to} onChange={event => setFilter('to', event.target.value)} /></label>{from && to && from > to && <p role="alert" className="text-xs text-red-700">The from date must be on or before the to date.</p>}</div>
    <div className="mb-4 flex items-center justify-between text-xs text-muted"><span>{filtered.length} {filtered.length === 1 ? 'report' : 'reports'}{query && <> matching &ldquo;{query}&rdquo;</>}</span>{params.size > 0 && <button className="font-medium text-brand-600" onClick={() => setParams({})}>Clear filters</button>}</div>
    {filtered.length ? <div className="panel overflow-hidden"><ReportTable reports={filtered} /></div> : <EmptyState title={reports.length ? 'No reports found' : undefined} description={reports.length ? 'Try another search or clear the filters to see your full history.' : undefined} action={!reports.length} />}
  </>;
}
