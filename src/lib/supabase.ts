import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

export const isSupabaseConfigured = Boolean(url && publishableKey);

let activeClient: SupabaseClient | null = null;
let activePin: string | null = null;

/** Public unprivileged client for checking/verifying PIN status before unlocking. */
export const baseClient: SupabaseClient | null =
  url && publishableKey
    ? createClient(url, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

/** Return a Supabase client scoped with the unlocked device PIN header. */
export function getSyncedClient(pin: string): SupabaseClient | null {
  if (!url || !publishableKey) return null;
  if (activeClient && activePin === pin) return activeClient;

  activePin = pin;
  activeClient = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { 'x-gridline-pin': pin },
    },
    realtime: {
      params: { eventsPerSecond: 10 },
    },
  });
  return activeClient;
}

export function clearSyncedClient(): void {
  activeClient = null;
  activePin = null;
}
