import type { MedicalReport } from '../domain/models.ts';
import { formatDate, rangeStatus } from '../domain/health.ts';

export async function exportReports(reports: MedicalReport[], patientName: string) {
  if (!reports.length) throw new Error('There are no reports to export.');
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF();
  for (const [index, report] of reports.entries()) {
    if (index) doc.addPage();
    doc.setFontSize(22);
    doc.setTextColor(20, 117, 101);
    doc.text('VitalNest', 14, 20);
    doc.setTextColor(25, 47, 53);
    doc.setFontSize(11);
    const heading = `${patientName}\n${report.title}\n${formatDate(report.date)} | ${report.laboratory || 'Laboratory not specified'}\n${report.category}${report.specimen ? `\nSpecimen: ${report.specimen}` : ''}`;
    const headingLines = doc.splitTextToSize(heading, 180);
    doc.text(headingLines, 14, 31);
    autoTable(doc, {
      startY: 34 + headingLines.length * 5,
      head: [['Test', 'Result', 'Unit', 'Reference range', 'Method', 'Range status']],
      body: [...report.observations.map(item => [
        item.name, String(item.value), item.unit,
        item.referenceLow === null && item.referenceHigh === null ? 'Not provided' :
          `${item.referenceLow ?? '-'} to ${item.referenceHigh ?? '-'}`,
        item.method || '-',
        { 'in-range': 'In range', high: 'Above range', low: 'Below range', unknown: 'No reference' }[rangeStatus(item)],
      ]), ...(report.qualitativeResults ?? []).map(item => [item.name, item.value, '-', '-', item.method || '-', 'Not interpreted'])],
      headStyles: { fillColor: [20, 117, 101] },
      styles: { fontSize: 9, cellPadding: 3 },
      margin: { bottom: 30 },
    });
    if (report.notes) {
      autoTable(doc, { startY: undefined, body: [['Notes', report.notes]], styles: { fontSize: 9 }, theme: 'plain', margin: { bottom: 30 } });
    }
  }
  for (let page = 1; page <= doc.getNumberOfPages(); page++) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(110);
    doc.text('Personal health record. Reference flags are not a diagnosis. Review results with your clinician.', 14, 282);
    doc.text(`Generated ${formatDate(new Date().toISOString().slice(0, 10))} | ${page} / ${doc.getNumberOfPages()}`, 14, 288);
  }
  doc.save(`vitalnest-${reports.length === 1 ? reports[0].date : 'health-history'}.pdf`);
}
