import type { MedicalReport, Observation, PersonalProfile, ProfileRepository, ReportDraft, ReportRepository } from '../domain/models.ts';
import { sortReports } from '../domain/health.ts';

function observation(name: string, value: number, unit: string, low: number, high: number): Observation {
  return { id: crypto.randomUUID(), name, value, unit, referenceLow: low, referenceHigh: high };
}

function dateAt(monthsAgo: number, day: number): string {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth() - monthsAgo, Math.min(day, now.getDate()));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function seedReports(): MedicalReport[] {
  const bloodReports: MedicalReport[] = [5, 4, 3, 2, 1, 0].map((monthsAgo, index) => ({
    id: `demo-blood-${index}`,
    title: index === 5 ? 'Complete blood count' : 'Routine health checkup',
    date: dateAt(monthsAgo, 14),
    laboratory: 'Greenleaf Diagnostics',
    category: 'Blood work',
    notes: 'Fictional sample data for exploring VitalNest. Reference ranges are illustrative, not medical advice.',
    createdAt: `${dateAt(monthsAgo, 14)}T09:00:00Z`,
    observations: [
      observation('Hemoglobin', [12.4, 12.9, 12.7, 13.2, 13.1, 13.6][index], 'g/dL', 12, 16),
      observation('Fasting glucose', [108, 104, 106, 98, 99, 94][index], 'mg/dL', 70, 99),
      observation('Total cholesterol', [218, 210, 205, 198, 195, 188][index], 'mg/dL', 0, 200),
      observation('Platelets', [245, 260, 252, 268, 258, 272][index], '10^3/uL', 150, 450),
    ],
  }));
  return sortReports([
    ...bloodReports,
    {
      id: 'demo-thyroid', title: 'Thyroid function test', date: dateAt(0, 20),
      laboratory: 'Greenleaf Diagnostics', category: 'Thyroid', notes: 'Fictional sample data.',
      createdAt: `${dateAt(0, 20)}T10:00:00Z`,
      observations: [observation('TSH', 2.8, 'mIU/L', 0.4, 4)],
    },
    {
      id: 'demo-vitamin', title: 'Vitamin & wellness panel', date: dateAt(0, 24),
      laboratory: 'Citycare Labs', category: 'General', notes: 'Fictional sample data. Discuss results with a qualified clinician.',
      createdAt: `${dateAt(0, 24)}T10:00:00Z`,
      observations: [
        observation('Vitamin D', 24, 'ng/mL', 30, 100),
        observation('Vitamin B12', 425, 'pg/mL', 200, 900),
      ],
    },
  ]);
}

export class DemoReportRepository implements ReportRepository {
  private reports = seedReports();

  async list() { return structuredClone(sortReports(this.reports)); }

  async save(draft: ReportDraft) {
    const report: MedicalReport = { ...structuredClone(draft), id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    this.reports.unshift(report);
    return structuredClone(report);
  }

  async update(id: string, draft: ReportDraft) {
    const index = this.reports.findIndex(report => report.id === id);
    if (index < 0) throw new Error('This report no longer exists.');
    const report = { ...structuredClone(draft), id, createdAt: this.reports[index].createdAt };
    this.reports[index] = report;
    return structuredClone(report);
  }

  async remove(id: string) {
    if (!this.reports.some(report => report.id === id)) throw new Error('This report no longer exists.');
    this.reports = this.reports.filter(report => report.id !== id);
  }
}

export class DemoProfileRepository implements ProfileRepository {
  private profile: PersonalProfile | null = null;
  async get() { return structuredClone(this.profile); }
  async save(_accountId: string, profile: PersonalProfile) {
    this.profile = structuredClone(profile);
    return structuredClone(profile);
  }
}
