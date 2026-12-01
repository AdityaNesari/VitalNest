import { useId, useState } from 'react';
import { formatDate } from '../../domain/health.ts';

interface Point {
  id: string;
  date: string;
  value: number;
  referenceLow: number | null;
  referenceHigh: number | null;
}

export function TrendChart({ points, unit, name, small = false }: { points: Point[]; unit: string; name: string; small?: boolean }) {
  const gradient = useId().replace(/:/g, '');
  const [hovered, setHovered] = useState<number | null>(null);
  if (!points.length) return <div className="flex h-64 items-center justify-center text-sm text-muted">No results for this time period.</div>;
  const width = 720, height = small ? 90 : 255;
  const pad = small ? { left: 4, right: 4, top: 8, bottom: 8 } : { left: 46, right: 20, top: 22, bottom: 37 };
  const values = points.map(point => point.value);
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || Math.abs(max) * 0.1 || 1;
  const bottom = min - span * 0.45, top = max + span * 0.45;
  const chartHeight = height - pad.top - pad.bottom;
  const firstTime = Date.parse(points[0].date);
  const timeRange = Date.parse(points.at(-1)!.date) - firstTime;
  const coords = points.map(point => ({
    x: timeRange === 0 ? width / 2 : pad.left + (Date.parse(point.date) - firstTime) / timeRange * (width - pad.left - pad.right),
    y: pad.top + (top - point.value) / (top - bottom) * chartHeight,
  }));
  const line = coords.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ');
  const area = `${line} L ${coords.at(-1)!.x} ${height - pad.bottom} L ${coords[0].x} ${height - pad.bottom} Z`;
  const latest = points[hovered ?? points.length - 1];
  const tickIndexes = [...new Set([0, ...points.map((_, i) => i).filter(i => i % Math.max(1, Math.ceil(points.length / 6)) === 0), points.length - 1])];
  return <div className={small ? '' : 'relative'}>
    {!small && <div className="mb-1 flex items-baseline gap-2"><span className="text-3xl font-semibold tracking-tight">{latest.value}</span><span className="text-xs text-muted">{unit}</span><span className="ml-auto text-xs text-muted">{formatDate(latest.date)}</span></div>}
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${name} trend: ${points.map(p => `${p.date}: ${p.value} ${unit}`).join(', ')}`} className={`w-full overflow-visible ${small ? 'h-12' : 'chart-svg'}`} preserveAspectRatio={small ? 'none' : 'xMidYMid meet'}>
      <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#239782" stopOpacity=".17" /><stop offset="100%" stopColor="#239782" stopOpacity=".005" /></linearGradient></defs>
      {!small && Array.from({ length: 5 }, (_, i) => {
        const y = pad.top + i * chartHeight / 4;
        const value = top - i * (top - bottom) / 4;
        return <g key={i}><line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#e9efec" strokeDasharray="4 5" /><text x={pad.left - 13} y={y + 4} textAnchor="end" fill="#84928f" fontSize="11">{Number(value.toFixed(max < 20 ? 1 : 0))}</text></g>;
      })}
      <path d={area} fill={`url(#${gradient})`} />
      <path d={line} fill="none" stroke="#218878" strokeWidth={small ? 2 : 2.8} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {!small && coords.map((point, index) => <g key={`${points[index].id}-${index}`}>
        <circle cx={point.x} cy={point.y} r={hovered === index ? 6 : 4} fill="white" stroke="#218878" strokeWidth="2.5" />
        <circle cx={point.x} cy={point.y} r="15" fill="transparent" onMouseEnter={() => setHovered(index)} onMouseLeave={() => setHovered(null)}><title>{formatDate(points[index].date)}: {points[index].value} {unit}</title></circle>
      </g>)}
      {!small && tickIndexes.map(index => <text key={index} x={coords[index].x} y={height - 7} textAnchor="middle" fill="#84928f" fontSize="11">{formatDate(points[index].date, true)}</text>)}
    </svg>
    {!small && points.length === 1 && <p className="mt-2 text-xs text-muted">Add another result to see a trend.</p>}
  </div>;
}
