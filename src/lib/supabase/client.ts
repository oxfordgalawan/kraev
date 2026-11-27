import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

function requireClient(): SupabaseClient {
  if (!url || !publishableKey) {
    throw new Error(
      'Supabase client config missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) in .env.local.',
    );
  }
  return createClient(url, publishableKey);
}

let browserClient: SupabaseClient | null = null;

/** Browser / client-component Supabase client (publishable key). */
export function getSupabase(): SupabaseClient {
  if (typeof window === 'undefined') {
    return requireClient();
  }
  if (!browserClient) {
    browserClient = requireClient();
  }
  return browserClient;
}

export { getSupabase as supabase };