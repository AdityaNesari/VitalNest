import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeftIcon, ArrowRightIcon, ArrowUpTrayIcon, CameraIcon, CheckIcon, DocumentCheckIcon, DocumentTextIcon, LockClosedIcon, PencilSquareIcon, PlusIcon, ShieldCheckIcon, TrashIcon } from '@heroicons/react/24/outline';
import { errorMessage, useApp } from '../../application/store.ts';
import { canonicalTestName, extractObservations, extractQualitativeResults, extractReportDetails, extractResultMethods, needsUnitReview, suggestUnitCorrection } from '../../domain/extract.ts';
import { reportCategories } from '../../domain/models.ts';
import type { MedicalReport, Observation, QualitativeResult, ReportCategory } from '../../domain/models.ts';
import { today } from '../../domain/health.ts';
import { Alert, Button, EmptyState, Loading, PageHeading } from '../components/ui.tsx';

interface EditableResult {
  id: string;
  name: string;
  value: string;
  unit: string;
  low: string;
  high: string;
  suggestedUnit: string;
  rangeReread: boolean;
  method: string;
}

function blankResult(): EditableResult {
  return { id: crypto.randomUUID(), name: '', value: '', unit: '', low: '', high: '', method: '', suggestedUnit: '', rangeReread: false };
}

function editable(item: Observation, original?: Observation): EditableResult {
  const suspicious = needsUnitReview(item.unit);
  return { id: item.id, name: item.name, value: String(item.value), unit: suspicious ? suggestUnitCorrection(item.unit) ?? '' : item.unit, method: item.method ?? '', suggestedUnit: suspicious ? item.unit : '', rangeReread: !!original && (original.referenceLow !== item.referenceLow || original.referenceHigh !== item.referenceHigh), low: item.referenceLow === null ? '' : String(item.referenceLow), high: item.referenceHigh === null ? '' : String(item.referenceHigh) };
}

export function EditReport() {
  const { id } = useParams();
  const reports = useApp(state => state.reports);
  const loading = useApp(state => state.loading);
  const report = reports.find(item => item.id === id);
  if (loading) return <Loading />;
  if (!report) return <EmptyState title="Report not found" description="This report may have been deleted, or it belongs to a different account." action={false} />;
  return <Upload key={report.id} report={report} />;
}

export default function Upload({ report }: { report?: MedicalReport }) {
  const [step, setStep] = useState<'choose' | 'review'>(report ? 'review' : 'choose');
  const [title, setTitle] = useState(report?.title ?? '');
  const [date, setDate] = useState(report?.date ?? '');
  const [laboratory, setLaboratory] = useState(report?.laboratory ?? '');
  const [specimen, setSpecimen] = useState(report?.specimen ?? '');
  const [category, setCategory] = useState<ReportCategory>(report?.category ?? 'Blood work');
  const [notes, setNotes] = useState(report?.notes ?? '');
  const [rows, setRows] = useState<EditableResult[]>(() => report?.observations.map(item => ({
    id: item.id, name: item.name, value: String(item.value), unit: item.unit,
    low: item.referenceLow === null ? '' : String(item.referenceLow),
    high: item.referenceHigh === null ? '' : String(item.referenceHigh),
    method: item.method ?? '', suggestedUnit: '', rangeReread: false,
  })) ?? []);
  const [qualitative, setQualitative] = useState<QualitativeResult[]>(() => report?.qualitativeResults ?? []);
  const [rawText, setRawText] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [ocrMessage, setOcrMessage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewIsImage, setPreviewIsImage] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const save = useApp(state => state.save);
  const update = useApp(state => state.update);
  const mode = useApp(state => state.mode);
  const navigate = useNavigate();

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const readFile = async (file: File) => {
    if (busy) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true); setError(''); setProgress(0); setOcrMessage('');
    try {
      const { recognizeDocument } = await import('../../infrastructure/ocr.ts');
      const { text, enhancedText } = await recognizeDocument(file, value => { if (!controller.signal.aborted) setProgress(value); }, controller.signal);
      if (controller.signal.aborted) return;
      const results = extractObservations(enhancedText);
      const qualitativeResults = extractQualitativeResults(text);
      const methods = extractResultMethods(text);
      const nameCounts = new Map<string, number>();
      for (const result of results) {
        const key = result.name.toLowerCase();
        nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
      }
      for (const [name, count] of nameCounts) if (count > 1) methods.delete(name);
      const originalResults = extractObservations(text, () => '');
      if (results.length !== originalResults.length) throw new Error('The OCR readings could not be matched reliably.');
      if (results.length + qualitativeResults.length > 100) throw new Error('More than 100 test results were found. Split the report into smaller files or enter its results separately.');
      const details = extractReportDetails(text);
      setRawText(text); setRows(results.length ? results.map((item, index) => editable({ ...item, method: methods.get(item.name.toLowerCase()) ?? '' }, originalResults[index])) : qualitativeResults.length ? [] : [blankResult()]);
      setQualitative(qualitativeResults);
      setFileName(file.name);
      setPreviewUrl(URL.createObjectURL(file));
      setPreviewIsImage(file.type.startsWith('image/'));
      setTitle(details.title ?? file.name.replace(/\.[^.]+$/, '').replace(/[_-]/g, ' '));
      setDate(details.date ?? '');
      setLaboratory(details.laboratory ?? '');
      setSpecimen(details.specimen);
      setCategory(details.category ?? 'Other');
      const structuredNames = new Set(results.map(item => item.name.toLowerCase()));
      const structuredQualitative = new Set(qualitativeResults.map(item => `${item.name}: ${item.value}`));
      const remainingNotes = details.notes.split('\n').filter(line => {
        if (details.specimen && line === `Specimen: ${details.specimen}`) return false;
        if (structuredQualitative.has(line)) return false;
        const method = /^Method - (.+): (.+)$/.exec(line);
        return !method || !structuredNames.has(canonicalTestName(method[1]).toLowerCase()) || methods.get(canonicalTestName(method[1]).toLowerCase()) !== method[2];
      }).join('\n');
      setNotes(remainingNotes);
      const count = results.length + qualitativeResults.length;
      const message = count
        ? `${count} test ${count === 1 ? 'result was' : 'results were'} detected. Extraction can miss or misread rows, units, dates and ranges. Compare every field and add any missing results.`
        : 'No test rows were detected. Enter results manually using your original report or the extracted text below.';
      setOcrMessage(remainingNotes.length > 3000 ? `${message} The extracted notes exceed 3,000 characters; shorten them before saving.` : message);
      setStep('review'); setReviewed(false);
    } catch (error) {
      if (!controller.signal.aborted) setError(`Could not read the report. ${errorMessage(error)} You can still enter results manually.`);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void readFile(file);
  };
  const updateRow = (id: string, key: keyof Omit<EditableResult, 'id' | 'suggestedUnit' | 'rangeReread'>, value: string) => {
    setRows(previous => previous.map(row => row.id === id ? { ...row, [key]: value } : row));
    setReviewed(false);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    if (!reviewed) { setError('Please confirm that you have checked all details against the original report.'); return; }
    setBusy(true);
    try {
      const draft = {
        title, date, laboratory, specimen, category, notes, qualitativeResults: qualitative,
        observations: rows.map(row => ({
          id: row.id, name: row.name, value: row.value.trim() ? Number(row.value) : NaN, unit: row.unit,
          referenceLow: row.low.trim() ? Number(row.low) : null,
          referenceHigh: row.high.trim() ? Number(row.high) : null,
          method: row.method,
        })),
      };
      const saved = report ? await update(report.id, draft) : await save(draft);
      setRawText('');
      navigate(`/reports/${saved.id}`);
    } catch (error) { setError(errorMessage(error)); setBusy(false); }
  };
  return <>
    <PageHeading eyebrow="ONE MORE PIECE OF YOUR STORY" title={report ? 'Edit medical report' : 'Add a medical report'} description={report ? 'Update your saved report and review the changes.' : 'Extract report details on your device. Original files are never stored.'} />
    {!report && <div className="mb-7 flex items-center gap-3 text-xs"><span className={`step-circle ${step === 'choose' ? 'step-current' : 'step-complete'}`}>{step === 'review' ? <CheckIcon className="h-3.5 w-3.5" /> : '1'}</span><span className={step === 'choose' ? 'font-semibold' : 'text-muted'}>Choose a report</span><span className="mx-1 h-px w-8 bg-[#dce6df]" /><span className={`step-circle ${step === 'review' ? 'step-current' : ''}`}>2</span><span className={step === 'review' ? 'font-semibold' : 'text-muted'}>Review & save</span></div>}
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0">
        {error && <div className="mb-5"><Alert tone="error">{error}</Alert></div>}
        {step === 'choose' ? <section className="panel p-5 sm:p-8">
          <div className="mb-6"><h2 className="text-lg font-semibold">Let&apos;s start with your report</h2><p className="mt-2 text-sm leading-6 text-muted">Choose a PDF or a clear, upright photo with the full test name, value, unit, and reference range visible.</p></div>
          <input ref={uploadRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" onChange={onFile} className="sr-only" aria-label="Upload report file" disabled={busy} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={onFile} className="sr-only" aria-label="Take report photo" disabled={busy} />
          <div className={`drop-zone ${dragging ? 'drop-active' : ''}`} onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); if (event.dataTransfer.files[0] && !busy) void readFile(event.dataTransfer.files[0]); }}>
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-500"><ArrowUpTrayIcon className="h-7 w-7" /></div><h3 className="text-base font-medium">A report today. A clearer picture tomorrow.</h3><p className="mb-5 mt-2 text-xs text-muted">Drag & drop your report here, or choose a file</p><Button type="button" disabled={busy} onClick={() => uploadRef.current?.click()}><PlusIcon className="h-4 w-4" />Choose file</Button><p className="mt-4 text-[10px] text-muted">PDF, JPG, PNG, WebP · Up to 15 MB · English text</p>
          </div>
          {busy ? <div className="mt-6" role="status"><div className="mb-3 flex items-center gap-2 text-xs text-brand-600"><span className="spinner" />{progress ? `Reading your report... ${progress}%` : 'Preparing document reader... OCR may take a minute.'}</div><progress className="h-1.5 w-full accent-[#218878]" max={100} value={progress || undefined} /><p className="mt-2 text-[10px] text-muted">Keep this page open. Your file stays on this device.</p></div> : <><div className="my-6 flex items-center gap-4 text-[10px] uppercase tracking-widest text-[#9aa69e]"><span className="h-px flex-1 bg-[#edf1ee]" />Or<span className="h-px flex-1 bg-[#edf1ee]" /></div><div className="flex flex-wrap justify-center gap-3"><Button variant="secondary" onClick={() => cameraRef.current?.click()}><CameraIcon className="h-4 w-4" />Take a photo</Button><Button variant="ghost" onClick={() => { setDate(today()); setStep('review'); setRows([blankResult()]); setReviewed(false); setError(''); }}><PencilSquareIcon className="h-4 w-4" />Enter manually</Button></div><p className="mt-4 text-center text-[10px] text-muted">Camera capture is available on supported mobile browsers.</p></>}
        </section> : <form onSubmit={event => void submit(event)} className="space-y-5">
          {ocrMessage && <Alert>{ocrMessage}</Alert>}
          <section className="panel p-5 sm:p-6"><h2 className="mb-5 font-semibold">Report details</h2>{fileName && <p className="mb-5 flex items-center gap-2 break-all text-xs text-muted"><DocumentTextIcon className="h-4 w-4 shrink-0" />Read locally from {fileName} · original file not retained</p>}<div className="grid gap-5 sm:grid-cols-2">
            <label className="field-label">Report title<input className="input" value={title} onChange={event => { setTitle(event.target.value); setReviewed(false); }} maxLength={150} required placeholder="e.g. Complete blood count" /></label>
            <label className="field-label">Test date<input className="input" type="date" min="1900-01-01" max="9999-12-31" value={date} onChange={event => { setDate(event.target.value); setReviewed(false); }} required /></label>
            <label className="field-label">Laboratory <span className="font-normal text-muted">(optional)</span><input className="input" value={laboratory} onChange={event => { setLaboratory(event.target.value); setReviewed(false); }} maxLength={150} placeholder="Laboratory or hospital name" /></label>
            <label className="field-label">Specimen <span className="font-normal text-muted">(optional)</span><input className="input" value={specimen} onChange={event => { setSpecimen(event.target.value); setReviewed(false); }} maxLength={150} placeholder="e.g. Blood, urine" /></label>
            <label className="field-label">Category<select className="input" value={category} onChange={event => { setCategory(event.target.value as ReportCategory); setReviewed(false); }}>{reportCategories.map(item => <option key={item}>{item}</option>)}</select></label>
          </div></section>
          {previewUrl && <details className="panel p-5"><summary className="cursor-pointer text-xs font-semibold">Compare with the original report (temporary)</summary><p className="my-3 text-xs leading-5 text-muted">The file stays on this device and is released when you leave this page.</p>{previewIsImage ? <div className="max-h-[32rem] overflow-auto"><img src={previewUrl} alt="Original report for comparison" className="h-auto min-w-[600px] max-w-full" /></div> : <a className="text-link" href={previewUrl} target="_blank" rel="noopener noreferrer">Open original PDF in a new tab <ArrowRightIcon className="h-3 w-3" /></a>}</details>}
          <section className="panel overflow-hidden"><div className="border-b border-[#edf1ee] p-5 sm:p-6"><h2 className="font-semibold">Test results <span className="ml-1 text-xs font-normal text-muted">({rows.length + qualitative.length})</span></h2><p className="mt-2 text-xs leading-5 text-muted">Check every value, unit, method and reference limit against the original. Add missing results manually.</p></div><div className="space-y-4 p-5 sm:p-6">{rows.map((row, index) => <fieldset key={row.id} className="result-editor"><legend className="px-1 text-[10px] font-semibold uppercase tracking-widest text-muted">Numeric result {index + 1}</legend><div className="mb-3 flex items-end gap-3"><label className="field-label flex-1">Test name<input className="input" value={row.name} onChange={event => updateRow(row.id, 'name', event.target.value)} required maxLength={100} placeholder="e.g. Hemoglobin" /></label><button type="button" className="icon-btn mb-0.5 text-[#b58b80]" onClick={() => { setRows(previous => previous.filter(item => item.id !== row.id)); setReviewed(false); }} aria-label={`Remove numeric result ${index + 1}`}><TrashIcon className="h-4 w-4" /></button></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><label className="field-label">Value<input className="input" type="number" step="any" value={row.value} onChange={event => updateRow(row.id, 'value', event.target.value)} required placeholder="13.6" /></label><label className="field-label">Unit<input className="input" value={row.unit} onChange={event => updateRow(row.id, 'unit', event.target.value)} required maxLength={40} placeholder="g/dL" /></label><label className="field-label">Ref. low<input className="input" type="number" step="any" value={row.low} onChange={event => updateRow(row.id, 'low', event.target.value)} placeholder="Optional" /></label><label className="field-label">Ref. high<input className="input" type="number" step="any" value={row.high} onChange={event => updateRow(row.id, 'high', event.target.value)} placeholder="Optional" /></label></div><label className="field-label mt-3">Method (optional)<input className="input" value={row.method} onChange={event => updateRow(row.id, 'method', event.target.value)} maxLength={150} /></label>{(row.suggestedUnit || row.rangeReread) && <div className="mt-3 text-xs leading-5 text-[#a06e38]">{row.suggestedUnit && <p>OCR read the unit as &ldquo;{row.suggestedUnit}&rdquo;. {row.unit ? 'The unit shown is a suggestion, not a certain reading.' : 'Enter the unit from the report.'}</p>}{row.rangeReread && <p>A second OCR reading suggested a different reference range. Check it against the original.</p>}</div>}</fieldset>)}
          {qualitative.map((row, index) => <fieldset key={row.id} className="result-editor"><legend className="px-1 text-[10px] font-semibold uppercase tracking-widest text-muted">Qualitative result {index + 1}</legend><div className="mb-3 flex items-end gap-3"><label className="field-label flex-1">Test name<input className="input" value={row.name} onChange={event => { setQualitative(previous => previous.map(item => item.id === row.id ? { ...item, name: event.target.value } : item)); setReviewed(false); }} required maxLength={100} /></label><button type="button" className="icon-btn mb-0.5 text-[#b58b80]" onClick={() => { setQualitative(previous => previous.filter(item => item.id !== row.id)); setReviewed(false); }} aria-label={`Remove qualitative result ${index + 1}`}><TrashIcon className="h-4 w-4" /></button></div><div className="grid gap-3 sm:grid-cols-2"><label className="field-label">Result<input className="input" value={row.value} onChange={event => { setQualitative(previous => previous.map(item => item.id === row.id ? { ...item, value: event.target.value } : item)); setReviewed(false); }} required maxLength={200} placeholder="e.g. Negative" /></label><label className="field-label">Method (optional)<input className="input" value={row.method} onChange={event => { setQualitative(previous => previous.map(item => item.id === row.id ? { ...item, method: event.target.value } : item)); setReviewed(false); }} maxLength={150} /></label></div></fieldset>)}
          <div className="flex flex-wrap gap-3"><Button type="button" variant="secondary" disabled={rows.length + qualitative.length >= 100} onClick={() => { setRows(previous => [...previous, blankResult()]); setReviewed(false); }}><PlusIcon className="h-4 w-4" />Add numeric result</Button><Button type="button" variant="secondary" disabled={rows.length + qualitative.length >= 100} onClick={() => { setQualitative(previous => [...previous, { id: crypto.randomUUID(), name: '', value: '', method: '' }]); setReviewed(false); }}><PlusIcon className="h-4 w-4" />Add qualitative result</Button></div></div></section>
          {rawText && <details className="panel p-5"><summary className="cursor-pointer text-xs font-semibold">View extracted text (temporary, not saved)</summary><pre className="mt-4 max-h-72 overflow-auto whitespace-pre-wrap text-xs leading-6 text-muted">{rawText}</pre></details>}
          <section className="panel p-5 sm:p-6"><label className="field-label">Notes <span className="font-normal text-muted">(optional)</span><textarea className="input min-h-24 resize-y" value={notes} onChange={event => { setNotes(event.target.value); setReviewed(false); }} maxLength={3000} placeholder="Add context you want to remember..." /></label></section>
          <div className="rounded-xl border border-[#dce9df] bg-[#f0f7f1] p-5"><label className="flex cursor-pointer items-start gap-3 text-xs leading-6"><input className="mt-1 h-4 w-4 shrink-0 accent-[#218878]" type="checkbox" checked={reviewed} onChange={event => setReviewed(event.target.checked)} required /><span>I have checked all test values, units, reference ranges, and the test date against the original report. I understand OCR can miss or misread information.</span></label>{mode === 'demo' && <p className="ml-7 mt-2 text-[10px] text-muted">Demo changes are temporary. Sign in to save your history permanently.</p>}</div>
          <div className="flex flex-wrap items-center justify-between gap-3">{report ? <Link to={`/reports/${report.id}`} className="btn btn-ghost"><ArrowLeftIcon className="h-4 w-4" />Cancel</Link> : <Button type="button" variant="ghost" disabled={busy} onClick={() => {
            setStep('choose'); setRawText(''); setRows([]); setOcrMessage(''); setFileName(''); setPreviewUrl(''); setPreviewIsImage(false); setError('');
            setTitle(''); setDate(''); setLaboratory(''); setSpecimen(''); setQualitative([]); setCategory('Blood work'); setNotes(''); setReviewed(false);
          }}><ArrowLeftIcon className="h-4 w-4" />Start over</Button>}<Button type="submit" disabled={busy || !reviewed || !(rows.length + qualitative.length)}><DocumentCheckIcon className="h-4 w-4" />{busy ? 'Saving...' : report ? 'Save changes' : 'Save reviewed report'}<ArrowRightIcon className="h-4 w-4" /></Button></div>
        </form>}
      </div>
      <aside className="space-y-5"><div className="rounded-2xl border border-[#dfeae1] bg-[#eef5ee] p-6"><span className="mb-4 inline-flex rounded-xl bg-white/70 p-3 text-brand-600"><ShieldCheckIcon className="h-6 w-6" /></span><h2 className="text-base font-semibold">Your report. Your privacy.</h2><div className="mt-5 space-y-5">{[{ icon: LockClosedIcon, title: 'Files stay on your device', text: 'PDF extraction and OCR run in your browser. Original files are never sent to our database or an AI service.' }, { icon: PencilSquareIcon, title: 'You always have the final say', text: 'Review and correct every result before anything is saved.' }, { icon: DocumentCheckIcon, title: 'Only the details that matter', text: 'Only reviewed report details, test results, and your notes are saved.' }].map(item => <div key={item.title} className="flex gap-3"><item.icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" /><div><h3 className="text-xs font-medium">{item.title}</h3><p className="mt-1.5 text-[11px] leading-5 text-[#809080]">{item.text}</p></div></div>)}</div></div><p className="px-2 text-[11px] leading-6 text-muted">For best results, use a well-lit, straight-on photo without glare. English lab results work best. Handwriting, unusual layouts, and missing units may need manual entry.</p><Link to="/settings#privacy" className="text-link px-2">More about your privacy <ArrowRightIcon className="h-3 w-3" /></Link></aside>
    </div>
  </>;
}
