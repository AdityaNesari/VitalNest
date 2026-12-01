import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, useApp } from './store.ts';
import { ReportService } from './report-service.ts';
import type { Account, AuthRepository, MedicalReport, ReportRepository } from '../domain/models.ts';

test('switching from an account to demo rejects stale loads and sign-out clears private state', async () => {
  let callback: ((account: Account | null) => void) | undefined;
  let resolveAccount: ((reports: MedicalReport[]) => void) | undefined;
  const privateReport: MedicalReport = {
    id: 'private', title: 'Private report', date: '2026-01-01', laboratory: '', category: 'General', notes: '',
    createdAt: '2026-01-01T10:00:00Z',
    observations: [{ id: '1', name: 'Glucose', value: 95, unit: 'mg/dL', referenceLow: null, referenceHigh: null }],
  };
  const auth: AuthRepository = {
    getAccount: async () => null,
    subscribe: handler => { callback = handler; return () => {}; },
    signIn: async () => {}, signInWithGoogle: async () => {}, signUp: async () => false, signOut: async () => {},
    resetPassword: async () => {}, changePassword: async () => {}, updateName: async () => {},
  };
  const base: ReportRepository = {
    list: async () => [],
    save: async draft => ({ ...draft, id: 'new', createdAt: new Date().toISOString() }),
    update: async (id, draft) => ({ ...draft, id, createdAt: new Date().toISOString() }),
    remove: async () => {},
  };
  await initializeApp({
    auth, configured: true, demo: new ReportService(base),
    account: new ReportService({ ...base, list: () => new Promise(resolve => { resolveAccount = resolve; }) }),
  });
  assert.equal(useApp.getState().mode, 'signed-out');
  callback?.({ id: 'owner', name: 'Owner', email: 'owner@example.test' });
  assert.equal(useApp.getState().mode, 'account');
  useApp.getState().enterDemo();
  await Promise.resolve();
  resolveAccount?.([privateReport]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(useApp.getState().mode, 'demo');
  assert.deepEqual(useApp.getState().reports, []);
  useApp.getState().leaveDemo();
  resolveAccount?.([privateReport]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(useApp.getState().reports[0].id, 'private');
  callback?.(null);
  assert.equal(useApp.getState().mode, 'signed-out');
  assert.deepEqual(useApp.getState().reports, []);
  await assert.rejects(() => useApp.getState().save(privateReport), /sign in/);
});
