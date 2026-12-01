import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { errorMessage, useApp } from '../../application/store.ts';
import { accountProfileRepository, demoProfileRepository } from '../../composition.ts';
import type { PersonalProfile } from '../../domain/models.ts';
import { today } from '../../domain/health.ts';
import { ageOn, isValidBirthDate, normalizeProfile } from '../../domain/profile.ts';
import { Alert, Button } from './ui.tsx';

export function ProfileForm({ demo, accountId }: { demo: boolean; accountId: string }) {
  const repository = demo ? demoProfileRepository : accountProfileRepository;
  const notify = useApp(state => state.notify);
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(false);

  const show = (profile: PersonalProfile | null) => {
    setBirthDate(profile?.dateOfBirth ?? '');
    setGender(profile?.gender ?? '');
    setHeight(profile?.heightCm === null || profile?.heightCm === undefined ? '' : String(profile.heightCm));
    setWeight(profile?.weightKg === null || profile?.weightKg === undefined ? '' : String(profile.weightKg));
  };
  useEffect(() => {
    let cancelled = false;
    active.current = true;
    void repository.get(accountId).then(profile => {
      if (!cancelled) { show(profile); setLoading(false); setLoadFailed(false); }
    }).catch(error => {
      if (!cancelled) { setError(errorMessage(error)); setLoading(false); setLoadFailed(true); }
    });
    return () => { cancelled = true; active.current = false; };
  }, [repository, accountId, attempt]);
  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const profile = normalizeProfile({
        dateOfBirth: birthDate || null, gender,
        heightCm: height.trim() ? Number(height) : null,
        weightKg: weight.trim() ? Number(weight) : null,
      });
      const saved = await repository.save(accountId, profile);
      if (active.current) { show(saved); notify(demo ? 'Demo profile updated for this session.' : 'Personal details updated.'); }
    } catch (error) {
      if (active.current) setError(errorMessage(error));
    } finally {
      if (active.current) setBusy(false);
    }
  };
  return <section className="panel p-6"><h2 className="font-semibold">Personal information</h2><p className="mb-5 mt-2 text-xs leading-5 text-muted">Optional current details. Height and weight are not tracked as history.</p>
    {error && <div className="mb-5"><Alert tone="error">{error}</Alert></div>}
    {loading ? <p className="text-sm text-muted" role="status">Loading personal information...</p> : loadFailed ? <Button type="button" variant="secondary" onClick={() => { setError(''); setLoading(true); setAttempt(value => value + 1); }}>Try loading again</Button> : <form onSubmit={event => void save(event)} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="field-label">Date of birth<input className="input" type="date" min="1900-01-01" max={today()} value={birthDate} onChange={event => setBirthDate(event.target.value)} /><span className="font-normal text-muted">{birthDate && isValidBirthDate(birthDate) ? `Age: ${ageOn(birthDate)} years` : 'Age is calculated from your date of birth.'}</span></label>
        <label className="field-label">Gender<input className="input" value={gender} onChange={event => setGender(event.target.value)} maxLength={80} placeholder="Optional" /></label>
        <label className="field-label">Height (cm)<input className="input" type="number" min="0.001" max="1000" step="any" value={height} onChange={event => setHeight(event.target.value)} placeholder="Optional" /></label>
        <label className="field-label">Weight (kg)<input className="input" type="number" min="0.001" max="1000" step="any" value={weight} onChange={event => setWeight(event.target.value)} placeholder="Optional" /></label>
      </div>
      <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save personal information'}</Button>
    </form>}
  </section>;
}
