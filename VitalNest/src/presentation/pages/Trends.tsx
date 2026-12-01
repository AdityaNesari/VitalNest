import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRightIcon, ArrowTrendingUpIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';
import { useApp } from '../../application/store.ts';
import { formatDate, latestMetrics, metricKey, metricSeries, rangeStatus } from '../../domain/health.ts';
import { EmptyState, Loading, PageHeading, SectionTitle, StatusBadge } from '../components/ui.tsx';
import { TrendChart } from '../components/TrendChart.tsx';

export default function Trends() {
  const { reports, loading } = useApp();
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState('all');
  const [showTable, setShowTable] = useState(true);
  const [matching, setMatching] = useState<{ base: string; names: string[] }>({ base: '', names: [] });
  const metrics = latestMetrics(reports);
  const currentKey = params.get('metric') ?? '';
  const selected = metrics.find(item => metricKey(item) === currentKey) ?? metrics.find(item => item.name === 'Hemoglobin') ?? metrics[0];
  if (loading && !reports.length) return <Loading />;
  if (!selected) return <><PageHeading title="Your health, in perspective." description="Follow your vitals over time, one result at a time." /><EmptyState /></>;
  const selectedKey = metricKey(selected);
  const matchedNames = matching.base === selectedKey ? matching.names : [];
  const alternatives = metrics.filter(item => item.unit.trim() === selected.unit.trim() && metricKey(item) !== selectedKey);
  const allPoints = metricSeries(reports, selectedKey, matchedNames);
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - Number(period));
  const points = period === 'all' ? allPoints : allPoints.filter(point => Date.parse(`${point.date}T23:59:59`) >= cutoff.getTime());
  const first = points[0];
  const last = points.at(-1);
  const change = first && last ? last.value - first.value : 0;
  return <>
    <PageHeading eyebrow="THE BIGGER PICTURE" title="Your health, in perspective." description="Look beyond a single result. See the story your vitals tell." />
    <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
      <section className="panel min-w-0 p-4"><h2 className="mb-4 px-2 text-xs font-semibold">Tracked vitals <span className="ml-2 text-muted">({metrics.length})</span></h2><div className="flex gap-1 overflow-x-auto lg:block lg:space-y-1">{metrics.map(item => <button key={metricKey(item)} aria-pressed={metricKey(item) === selectedKey} onClick={() => setParams({ metric: metricKey(item) }, { replace: true })} className={`metric-button ${metricKey(item) === selectedKey ? 'metric-selected' : ''}`}><span className="block text-xs font-medium">{item.name}</span><span className="mt-1.5 block text-[10px] opacity-70">{item.value} {item.unit}</span></button>)}</div></section>
      <div className="min-w-0 space-y-5">
        <section className="panel p-5 sm:p-7"><SectionTitle title={selected.name} subtitle={`Results in ${selected.unit} · different units are kept separate`} action={<select className="chart-select" value={period} onChange={event => setPeriod(event.target.value)} aria-label="Trend time period"><option value="all">All time</option><option value="3">Last 3 months</option><option value="6">Last 6 months</option><option value="12">Last 12 months</option></select>} /><div className="mt-6"><TrendChart points={points} unit={selected.unit} name={selected.name} /></div><div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#edf1ee] pt-5"><p className="flex items-center gap-2 text-xs text-muted"><CalendarDaysIcon className="h-4 w-4" />{points.length} recorded {points.length === 1 ? 'result' : 'results'}</p><button className="text-link" onClick={() => setShowTable(!showTable)}>{showTable ? 'Hide' : 'View'} result history <ArrowRightIcon className="h-3 w-3" /></button></div></section>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="panel p-5"><p className="text-xs text-muted">Latest in this period</p><p className="mb-3 mt-3 text-2xl font-semibold">{last?.value ?? '—'} <span className="text-xs font-normal text-muted">{selected.unit}</span></p>{last && <StatusBadge status={rangeStatus(last)} />}</div>
          <div className="panel p-5"><p className="text-xs text-muted">Change from first result</p><p className="mb-2 mt-3 text-2xl font-semibold">{points.length > 1 ? `${change > 0 ? '+' : ''}${Number(change.toFixed(3))}` : '—'} <span className="text-xs font-normal text-muted">{selected.unit}</span></p><p className="text-[10px] text-muted">Direction alone is not good or bad.</p></div>
          <div className="panel p-5"><p className="text-xs text-muted">Latest reference range</p><p className="mb-2 mt-3 text-xl font-semibold">{last?.referenceLow ?? '—'} - {last?.referenceHigh ?? '—'}</p><p className="text-[10px] text-muted">{selected.unit} · as saved in your report</p></div>
        </div>
        {alternatives.length > 0 && <details className="panel p-5"><summary className="cursor-pointer text-sm font-semibold">Compare another test name</summary><p className="my-3 text-xs leading-6 text-muted">Select only names you have confirmed refer to the same test and specimen. Similar names or units do not guarantee equivalent tests. This comparison is temporary and does not change saved reports. Different units remain separate.</p><div className="space-y-3">{alternatives.map(item => <label className="flex items-center gap-2 text-xs" key={metricKey(item)}><input type="checkbox" checked={matchedNames.includes(item.name)} onChange={event => setMatching({ base: selectedKey, names: event.target.checked ? [...matchedNames, item.name] : matchedNames.filter(name => name !== item.name) })} />{item.name} ({item.unit})</label>)}</div></details>}
        {showTable && <section className="panel overflow-x-auto"><table className="report-table"><thead><tr><th>Date</th><th>Report</th><th>Test name</th><th>Laboratory</th><th>Method</th><th>Value</th><th>Status</th></tr></thead><tbody>{[...points].reverse().map((point, i) => <tr key={`${point.id}-${i}`}><td className="whitespace-nowrap">{formatDate(point.date)}</td><td><Link className="text-brand-600 hover:underline" to={`/reports/${point.reportId}`}>{point.reportTitle}</Link></td><td>{point.name}</td><td>{point.laboratory || 'Not specified'}</td><td>{point.method || 'Not specified'}</td><td className="whitespace-nowrap">{point.value} {point.unit}</td><td><StatusBadge status={rangeStatus(point)} /></td></tr>)}</tbody></table>{!points.length && <p className="p-6 text-sm text-muted">No results in this period.</p>}</section>}
        <div className="flex items-start gap-3 rounded-xl bg-[#edf4ef] p-5"><ArrowTrendingUpIcon className="h-5 w-5 shrink-0 text-brand-500" /><p className="text-xs leading-6 text-[#728879]">Trends help you ask better questions, not make diagnoses. Reference ranges can vary by age, sex, method, and lab. Always discuss changes with a qualified healthcare professional.</p></div>
      </div>
    </div>
  </>;
}
