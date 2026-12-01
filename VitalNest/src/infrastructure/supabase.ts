import { createClient } from '@supabase/supabase-js';
import type { User } from '@supabase/supabase-js';
import type { Account, AuthRepository, MedicalReport, Observation, QualitativeResult, PersonalProfile, ProfileRepository, ReportCategory, ReportDraft, ReportRepository } from '../domain/models.ts';
import { reportCategories } from '../domain/models.ts';
import { sortReports } from '../domain/health.ts';
import { signInWithGoogle } from './google-auth.ts';

type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
type ReportRow = {
  id: string;
  user_id: string;
  title: string;
  test_date: string;
  laboratory: string;
  category: string;
  notes: string;
  observations: Json;
  specimen: string;
  qualitative_results: Json;
  created_at: string;
};
type ProfileRow = {
  user_id: string;
  date_of_birth: string | null;
  gender: string;
  height_cm: number | null;
  weight_kg: number | null;
};
interface Database {
  public: {
    Tables: {
      reports: {
        Row: ReportRow;
        Insert: Omit<ReportRow, 'id' | 'created_at'>;
        Update: Partial<Omit<ReportRow, 'id' | 'created_at'>>;
        Relationships: [];
      };
      profiles: {
        Row: ProfileRow;
        Insert: ProfileRow;
        Update: Partial<ProfileRow>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
  };
}

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
export const isConfigured = Boolean(url && key && !url.includes('your-project') && !key.includes('your-public'));
export const supabase = isConfigured ? createClient<Database>(url!, key!, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
}) : null;

function client() {
  if (!supabase) throw new Error('Supabase is not configured. Add the environment variables described in the setup guide.');
  return supabase;
}

function account(user: User | null): Account | null {
  if (!user) return null;
  return { id: user.id, email: user.email ?? '', name: typeof user.user_metadata.full_name === 'string' ? user.user_metadata.full_name : 'Your account' };
}

export const authRepository: AuthRepository = {
  async getAccount() {
    const { data, error } = await client().auth.getSession();
    if (error) throw error;
    return account(data.session?.user ?? null);
  },
  subscribe(callback) {
    const { data } = client().auth.onAuthStateChange((_event, session) => callback(account(session?.user ?? null)));
    return () => data.subscription.unsubscribe();
  },
  async signIn(email, password) {
    const { error } = await client().auth.signInWithPassword({ email, password });
    if (error) throw error;
  },
  async signInWithGoogle() {
    await signInWithGoogle(client().auth, location.origin);
  },
  async signUp(name, email, password) {
    const { data, error } = await client().auth.signUp({
      email, password, options: { data: { full_name: name }, emailRedirectTo: location.origin },
    });
    if (error) throw error;
    return Boolean(data.session);
  },
  async signOut() {
    const { error } = await client().auth.signOut();
    if (error) throw error;
  },
  async resetPassword(email) {
    const { error } = await client().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` });
    if (error) throw error;
  },
  async changePassword(password) {
    const { error } = await client().auth.updateUser({ password });
    if (error) throw error;
  },
  async updateName(name) {
    const { error } = await client().auth.updateUser({ data: { full_name: name } });
    if (error) throw error;
  },
};

function isObservation(value: unknown): value is Observation {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && typeof row.name === 'string' && typeof row.unit === 'string' &&
    typeof row.value === 'number' && Number.isFinite(row.value) &&
    (row.referenceLow === null || (typeof row.referenceLow === 'number' && Number.isFinite(row.referenceLow))) &&
    (row.referenceHigh === null || (typeof row.referenceHigh === 'number' && Number.isFinite(row.referenceHigh))) &&
    (row.method === undefined || typeof row.method === 'string');
}

function isQualitativeResult(value: unknown): value is QualitativeResult {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && typeof row.name === 'string' && typeof row.value === 'string' && typeof row.method === 'string';
}

function mapReport(row: ReportRow): MedicalReport {
  if (row.specimen === undefined || row.qualitative_results === undefined) {
    throw new Error('Report details require the structured results migration. Ask your administrator to apply it using the setup guide.');
  }
  const observations: unknown = row.observations;
  const qualitativeResults: unknown = row.qualitative_results;
  const isCategory = (value: string): value is ReportCategory => reportCategories.some(category => category === value);
  if (!Array.isArray(observations) || !observations.every(isObservation) || !Array.isArray(qualitativeResults) || !qualitativeResults.every(isQualitativeResult) || !isCategory(row.category)) {
    throw new Error('A saved report has an unsupported format. Please contact your administrator.');
  }
  return {
    id: row.id, title: row.title, date: row.test_date, laboratory: row.laboratory,
    category: row.category, notes: row.notes, observations, specimen: row.specimen, qualitativeResults, createdAt: row.created_at,
  };
}

function throwReportError(error: { code: string; message: string }): never {
  if ((error.code === 'PGRST204' || error.code === '42703') && /specimen|qualitative_results/i.test(error.message)) {
    throw new Error('Report details require the structured results migration. Ask your administrator to apply it using the setup guide.');
  }
  throw new Error(error.message);
}

export class SupabaseReportRepository implements ReportRepository {
  async list() {
    const { data, error } = await client().from('reports').select('*').order('test_date', { ascending: false });
    if (error) throwReportError(error);
    return sortReports(data.map(mapReport));
  }

  async save(draft: ReportDraft) {
    const { data: auth, error: authError } = await client().auth.getUser();
    if (authError) throw authError;
    if (!auth.user) throw new Error('Your session expired. Please sign in again.');
    const { data, error } = await client().from('reports').insert({
      user_id: auth.user.id, title: draft.title, test_date: draft.date,
      laboratory: draft.laboratory, category: draft.category, notes: draft.notes,
      specimen: draft.specimen ?? '', qualitative_results: (draft.qualitativeResults ?? []).map(item => ({ ...item })),
      observations: draft.observations.map(item => ({ ...item })),
    }).select().single();
    if (error) throwReportError(error);
    return mapReport(data);
  }

  async update(id: string, draft: ReportDraft) {
    const { data, error } = await client().from('reports').update({
      title: draft.title, test_date: draft.date, laboratory: draft.laboratory,
      category: draft.category, notes: draft.notes,
      specimen: draft.specimen ?? '', qualitative_results: (draft.qualitativeResults ?? []).map(item => ({ ...item })),
      observations: draft.observations.map(item => ({ ...item })),
    }).eq('id', id).select().maybeSingle();
    if (error) throwReportError(error);
    if (!data) throw new Error('Report not found, or you no longer have permission to edit it.');
    return mapReport(data);
  }

  async remove(id: string) {
    const { data, error } = await client().from('reports').delete().eq('id', id).select('id');
    if (error) throw error;
    if (!data.length) throw new Error('Report not found, or you no longer have permission to delete it.');
  }
}

function throwProfileError(error: { code: string; message: string }): never {
  if (error.code === 'PGRST205' || error.code === '42P01') throw new Error('Personal information is unavailable. Apply the profiles migration described in the setup guide.');
  throw new Error(error.message);
}

export class SupabaseProfileRepository implements ProfileRepository {
  async get(accountId: string) {
    const { data: auth, error: authError } = await client().auth.getUser();
    if (authError) throw authError;
    if (!auth.user) throw new Error('Your session expired. Please sign in again.');
    if (auth.user.id !== accountId) throw new Error('Your account changed. Please reopen your personal information.');
    const { data, error } = await client().from('profiles').select('*').eq('user_id', accountId).maybeSingle();
    if (error) throwProfileError(error);
    return data ? { dateOfBirth: data.date_of_birth, gender: data.gender, heightCm: data.height_cm, weightKg: data.weight_kg } : null;
  }

  async save(accountId: string, profile: PersonalProfile) {
    const { data: auth, error: authError } = await client().auth.getUser();
    if (authError) throw authError;
    if (!auth.user) throw new Error('Your session expired. Please sign in again.');
    if (auth.user.id !== accountId) throw new Error('Your account changed. Please reopen your personal information.');
    const { data, error } = await client().from('profiles').upsert({
      user_id: accountId, date_of_birth: profile.dateOfBirth, gender: profile.gender,
      height_cm: profile.heightCm, weight_kg: profile.weightKg,
    }).select().single();
    if (error) throwProfileError(error);
    return { dateOfBirth: data.date_of_birth, gender: data.gender, heightCm: data.height_cm, weightKg: data.weight_kg };
  }
}
