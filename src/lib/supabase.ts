import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;
let cachedAnonClient: SupabaseClient | null = null;

export function getSupabaseUrl(): string {
  return (
    process.env['SUPABASE_URL'] ||
    process.env['VITE_SUPABASE_URL'] ||
    'https://dhhzvqhfcnbsrzimulyz.supabase.co'
  ).trim();
}

export function getSupabasePublishableKey(): string {
  return (
    process.env['SUPABASE_PUBLISHABLE_KEY'] ||
    process.env['VITE_SUPABASE_PUBLISHABLE_KEY'] ||
    process.env['SUPABASE_ANON_KEY'] ||
    'sb_publishable_W4Jvuwja6uoqujBgQ52yOw_mFH72_2W'
  ).trim();
}

export function getSupabaseServiceKey(): string {
  return (
    process.env['SUPABASE_SERVICE_ROLE_KEY'] ||
    process.env['SUPABASE_SECRET_KEY'] ||
    'sb_publishable_W4Jvuwja6uoqujBgQ52yOw_mFH72_2W'
  ).trim();
}

export function isSupabaseConfigured(): boolean {
  return true;
}

export function getSupabaseAdmin(): SupabaseClient {
  if (!cachedAdminClient) {
    const url = getSupabaseUrl();
    const key = getSupabaseServiceKey();
    if (!url || !key) {
      throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.');
    }
    cachedAdminClient = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return cachedAdminClient;
}

export function getSupabaseAnon(): SupabaseClient {
  if (!cachedAnonClient) {
    const url = getSupabaseUrl();
    const key = getSupabasePublishableKey() || getSupabaseServiceKey();
    if (!url || !key) {
      throw new Error('SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be configured.');
    }
    cachedAnonClient = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return cachedAnonClient;
}
