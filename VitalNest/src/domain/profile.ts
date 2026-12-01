import type { PersonalProfile } from './models.ts';
import { today } from './health.ts';

export function isValidBirthDate(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= '1900-01-01' && date <= today() &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}

export function normalizeProfile(profile: PersonalProfile): PersonalProfile {
  const date = profile.dateOfBirth || null;
  if (date && !isValidBirthDate(date)) {
    throw new Error('Enter a valid date of birth that is not in the future.');
  }
  const gender = profile.gender.trim();
  if (gender.length > 80) throw new Error('Keep gender under 80 characters.');
  for (const [label, value] of [['Height', profile.heightCm], ['Weight', profile.weightKg]] as const) {
    if (value !== null && (!Number.isFinite(value) || value <= 0 || value > 1000)) {
      throw new Error(`${label} must be greater than zero and at most 1,000.`);
    }
  }
  return { dateOfBirth: date, gender, heightCm: profile.heightCm, weightKg: profile.weightKg };
}

export function ageOn(dateOfBirth: string, date = today()): number {
  let age = Number(date.slice(0, 4)) - Number(dateOfBirth.slice(0, 4));
  if (date.slice(5) < dateOfBirth.slice(5)) age--;
  return age;
}
