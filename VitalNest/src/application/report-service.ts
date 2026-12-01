import type { ReportDraft, ReportRepository } from '../domain/models.ts';
import { validateDraft } from '../domain/health.ts';

export class ReportService {
  private repository: ReportRepository;

  constructor(repository: ReportRepository) {
    this.repository = repository;
  }

  list() { return this.repository.list(); }
  remove(id: string) { return this.repository.remove(id); }

  private normalize(draft: ReportDraft): ReportDraft {
    const normalized: ReportDraft = {
      title: draft.title.trim(), date: draft.date, laboratory: draft.laboratory.trim(),
      category: draft.category, notes: draft.notes.trim(),
      specimen: (draft.specimen ?? '').trim(),
      qualitativeResults: (draft.qualitativeResults ?? []).map(item => ({
        id: item.id, name: item.name.trim(), value: item.value.trim(), method: item.method.trim(),
      })),
      observations: draft.observations.map(item => ({
        id: item.id, name: item.name.trim(), value: item.value, unit: item.unit.trim(),
        referenceLow: item.referenceLow, referenceHigh: item.referenceHigh,
        ...(item.method?.trim() ? { method: item.method.trim() } : {}),
      })),
    };
    validateDraft(normalized);
    return normalized;
  }

  save(draft: ReportDraft) { return this.repository.save(this.normalize(draft)); }
  update(id: string, draft: ReportDraft) { return this.repository.update(id, this.normalize(draft)); }
}
