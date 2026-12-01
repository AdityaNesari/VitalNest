import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AuthError } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { hasOAuthCallbackError, signInWithGoogle } from './google-auth.ts';

test('Google sign-in uses the current origin and reports provider errors', async () => {
  let received: Parameters<SupabaseClient['auth']['signInWithOAuth']>[0] | undefined;
  const auth: Pick<SupabaseClient['auth'], 'signInWithOAuth'> = {
    async signInWithOAuth(credentials) {
      received = credentials;
      return { data: { provider: 'google', url: 'https://example.test/authorize' }, error: null };
    },
  };
  await signInWithGoogle(auth, 'http://127.0.0.1:5173');
  assert.deepEqual(received, { provider: 'google', options: { redirectTo: 'http://127.0.0.1:5173/login' } });

  const failure = new AuthError('Google provider unavailable');
  const failing: Pick<SupabaseClient['auth'], 'signInWithOAuth'> = {
    async signInWithOAuth() { return { data: { provider: 'google', url: null }, error: failure }; },
  };
  await assert.rejects(() => signInWithGoogle(failing, 'https://example.test'), failure);
});

test('OAuth callback errors are recognized in query or fragment without treating tokens as errors', () => {
  assert.equal(hasOAuthCallbackError('?error=access_denied', ''), true);
  assert.equal(hasOAuthCallbackError('', '#error_code=access_denied'), true);
  assert.equal(hasOAuthCallbackError('?error_description=cancelled', ''), true);
  assert.equal(hasOAuthCallbackError('', '#access_token=example&token_type=bearer'), false);
  assert.equal(hasOAuthCallbackError('', ''), false);
});
