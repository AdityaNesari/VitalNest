import { create } from 'zustand';
import type { Account, AuthRepository, MedicalReport, ReportDraft } from '../domain/models.ts';
import { sortReports } from '../domain/health.ts';
import type { ReportService } from './report-service.ts';

type Mode = 'demo' | 'account' | 'signed-out';
interface AppState {
  ready: boolean;
  mode: Mode;
  account: Account | null;
  reports: MedicalReport[];
  loading: boolean;
  error: string | null;
  toast: string | null;
  load: () => Promise<void>;
  save: (draft: ReportDraft) => Promise<MedicalReport>;
  update: (id: string, draft: ReportDraft) => Promise<MedicalReport>;
  remove: (id: string) => Promise<void>;
  enterDemo: () => void;
  leaveDemo: () => void;
  notify: (message: string | null) => void;
}

interface AppDependencies {
  auth: AuthRepository;
  configured: boolean;
  demo: ReportService;
  account: ReportService;
}

let dependencies: AppDependencies | null = null;
let contextVersion = 0;
const service = (mode: Mode) => {
  if (!dependencies) throw new Error('The application is still initializing.');
  if (mode === 'signed-out') throw new Error('Please sign in first.');
  return mode === 'demo' ? dependencies.demo : dependencies.account;
};

export const useApp = create<AppState>((set, get) => ({
  ready: false, mode: 'signed-out', account: null,
  reports: [], loading: false, error: null, toast: null,
  async load() {
    const version = contextVersion;
    set({ loading: true, error: null });
    try {
      const reports = await service(get().mode).list();
      if (version === contextVersion) set({ reports, loading: false });
    } catch (error) {
      if (version === contextVersion) set({ loading: false, error: errorMessage(error) });
    }
  },
  async save(draft) {
    const version = contextVersion;
    const report = await service(get().mode).save(draft);
    if (version !== contextVersion) throw new Error('Your account changed. Please reopen your reports.');
    set({ reports: sortReports([report, ...get().reports]), toast: 'Report saved. Your health history is up to date.' });
    return report;
  },
  async update(id, draft) {
    const version = contextVersion;
    const report = await service(get().mode).update(id, draft);
    if (version !== contextVersion) throw new Error('Your account changed. Please reopen your reports.');
    set({ reports: sortReports(get().reports.map(item => item.id === id ? report : item)), toast: 'Report updated.' });
    return report;
  },
  async remove(id) {
    const version = contextVersion;
    await service(get().mode).remove(id);
    if (version === contextVersion) set({ reports: get().reports.filter(report => report.id !== id), toast: 'Report deleted.' });
  },
  enterDemo() {
    contextVersion++;
    set({ mode: 'demo', reports: [], error: null, toast: null, loading: false });
    void get().load();
  },
  leaveDemo() {
    contextVersion++;
    const nextMode = get().account ? 'account' : 'signed-out';
    set({ mode: nextMode, reports: [], error: null, toast: null, loading: false });
    if (nextMode === 'account') void get().load();
  },
  notify: toast => set({ toast }),
}));

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

let initialization: Promise<void> | null = null;
export function initializeApp(options: AppDependencies) {
  dependencies ??= options;
  const { auth, configured } = dependencies;
  initialization ??= (async () => {
    if (!configured) {
      useApp.setState({ ready: true, mode: 'demo' });
      await useApp.getState().load();
      return;
    }
    let authEventVersion = 0;
    const applyAccount = (account: Account | null) => {
      const previous = useApp.getState();
      if (previous.ready && previous.account?.id === account?.id) {
        useApp.setState({ account });
        return;
      }
      contextVersion++;
      useApp.setState({ account, mode: account ? 'account' : 'signed-out', reports: [], ready: true, error: null, loading: false, toast: null });
      if (account) void useApp.getState().load();
    };
    auth.subscribe(account => {
      authEventVersion++;
      applyAccount(account);
    });
    const version = authEventVersion;
    try {
      const account = await auth.getAccount();
      if (version === authEventVersion) applyAccount(account);
    } catch (error) {
      useApp.setState({ ready: true, error: errorMessage(error) });
    }
  })();
  return initialization;
}
