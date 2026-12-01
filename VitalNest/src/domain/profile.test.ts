import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ageOn, normalizeProfile } from './profile.ts';

test('age changes on the birthday, including leap-day birthdays', () => {
  assert.equal(ageOn('2000-12-01', '2026-11-30'), 25);
  assert.equal(ageOn('2000-12-01', '2026-12-01'), 26);
  assert.equal(ageOn('2000-02-29', '2025-02-28'), 24);
  assert.equal(ageOn('2000-02-29', '2025-03-01'), 25);
});

test('profile validation preserves optional values and rejects invalid personal details', () => {
  const profile = { dateOfBirth: '2000-02-29', gender: '  Woman  ', heightCm: 165.5, weightKg: 60 };
  assert.deepEqual(normalizeProfile(profile), { ...profile, gender: 'Woman' });
  assert.deepEqual(normalizeProfile({ dateOfBirth: null, gender: '', heightCm: null, weightKg: null }), { dateOfBirth: null, gender: '', heightCm: null, weightKg: null });
  assert.throws(() => normalizeProfile({ ...profile, dateOfBirth: '2025-02-29' }), /date of birth/);
  assert.throws(() => normalizeProfile({ ...profile, dateOfBirth: '9999-12-31' }), /date of birth/);
  assert.throws(() => normalizeProfile({ ...profile, heightCm: 0 }), /Height/);
  assert.throws(() => normalizeProfile({ ...profile, weightKg: NaN }), /Weight/);
});
