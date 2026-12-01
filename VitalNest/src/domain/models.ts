export interface Observation {
  id: string;
  name: string;
  value: number;
  unit: string;
  referenceLow: number | null;
  referenceHigh: number | null;
  method?: string;
}

export interface QualitativeResult {
  id: string;
  name: string;
  value: string;
  method: string;
}

export interface MedicalReport {
  id: string;
  title: string;
  date: string;
  laboratory: string;
  category: ReportCategory;
  notes: string;
  observations: Observation[];
  specimen?: string;
  qualitativeResults?: QualitativeResult[];
  createdAt: string;
}

export type ReportCategory = 'Blood work' | 'Thyroid' | 'Diabetes' | 'General' | 'Other';
export const reportCategories: ReportCategory[] = ['Blood work', 'Thyroid', 'Diabetes', 'General', 'Other'];
export type ReportDraft = Omit<MedicalReport, 'id' | 'createdAt'>;
export type RangeStatus = 'in-range' | 'low' | 'high' | 'unknown';

export interface ReportRepository {
  list(): Promise<MedicalReport[]>;
  save(draft: ReportDraft): Promise<MedicalReport>;
  update(id: string, draft: ReportDraft): Promise<MedicalReport>;
  remove(id: string): Promise<void>;
}

export interface PersonalProfile {
  dateOfBirth: string | null;
  gender: string;
  heightCm: number | null;
  weightKg: number | null;
}

export interface ProfileRepository {
  get(accountId: string): Promise<PersonalProfile | null>;
  save(accountId: string, profile: PersonalProfile): Promise<PersonalProfile>;
}

export interface Account {
  id: string;
  email: string;
  name: string;
}

export interface AuthRepository {
  getAccount(): Promise<Account | null>;
  subscribe(callback: (account: Account | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signInWithGoogle(): Promise<void>;
  signUp(name: string, email: string, password: string): Promise<boolean>;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  changePassword(password: string): Promise<void>;
  updateName(name: string): Promise<void>;
}
