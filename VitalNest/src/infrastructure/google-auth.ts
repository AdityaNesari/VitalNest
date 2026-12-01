import type { SupabaseClient } from '@supabase/supabase-js';

export async function signInWithGoogle(auth: Pick<SupabaseClient['auth'], 'signInWithOAuth'>, origin: string): Promise<void> {
  const { error } = await auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${origin}/login` },
  });
  if (error) throw error;
}

export function hasOAuthCallbackError(search: string, hash: string): boolean {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.replace(/^#/, ''));
  return [query, fragment].some(params => ['error', 'error_code', 'error_description'].some(key => params.has(key)));
}
