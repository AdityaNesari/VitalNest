import { ReportService } from './application/report-service.ts';
import { initializeApp } from './application/store.ts';
import { DemoProfileRepository, DemoReportRepository } from './infrastructure/demo.ts';
import { authRepository, isConfigured, SupabaseProfileRepository, SupabaseReportRepository } from './infrastructure/supabase.ts';

export { authRepository, isConfigured };
export const demoProfileRepository = new DemoProfileRepository();
export const accountProfileRepository = new SupabaseProfileRepository();

const dependencies = {
  auth: authRepository,
  configured: isConfigured,
  demo: new ReportService(new DemoReportRepository()),
  account: new ReportService(new SupabaseReportRepository()),
};

export function bootstrap() {
  return initializeApp(dependencies);
}
