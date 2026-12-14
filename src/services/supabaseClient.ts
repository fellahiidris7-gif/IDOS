import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseBrowserConfig {
  url: string;
  anonKey: string;
  configured: boolean;
  misconfiguredReason: string | null;
}

export function validateSupabaseProjectUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl: string;
  reason: string | null;
} {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', reason: null };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: trimmed,
      reason: 'VITE_SUPABASE_URL is not a valid URL. Use your Project API URL (https://<project-ref>.supabase.co).',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      normalizedUrl: trimmed,
      reason: 'VITE_SUPABASE_URL must use https:// (or http:// for local Supabase CLI).',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'supabase.com' || parsed.pathname.includes('/dashboard/')) {
    const projectMatch = parsed.pathname.match(/\/project\/([a-z0-9]+)/i);
    const suggested = projectMatch
      ? `https://${projectMatch[1]}.supabase.co`
      : 'https://<project-ref>.supabase.co';
    return {
      valid: false,
      normalizedUrl: trimmed,
      reason: `VITE_SUPABASE_URL points to a Supabase Dashboard webpage instead of the Project API endpoint. Update VITE_SUPABASE_URL in Secrets to ${suggested}.`,
    };
  }

  return { valid: true, normalizedUrl: parsed.origin, reason: null };
}

export function getSupabaseBrowserConfig(): SupabaseBrowserConfig {
  const rawUrl = (import.meta.env?.VITE_SUPABASE_URL || '').trim();
  const anonKey = (import.meta.env?.VITE_SUPABASE_ANON_KEY || '').trim();
  const urlCheck = validateSupabaseProjectUrl(rawUrl);

  let misconfiguredReason = urlCheck.reason;
  if (!misconfiguredReason && urlCheck.valid && anonKey.length <= 10) {
    misconfiguredReason = 'VITE_SUPABASE_ANON_KEY is missing or incomplete.';
  }

  return {
    url: urlCheck.normalizedUrl,
    anonKey,
    configured: Boolean(urlCheck.valid && anonKey.length > 10),
    misconfiguredReason,
  };
}

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseBrowserConfig();
  if (!cfg.configured) return null;

  const cacheSignature = `${cfg.url}::${cfg.anonKey}`;
  if (cachedClient && cachedKey === cacheSignature) {
    return cachedClient;
  }

  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'idris_os_supabase_auth_v1',
    },
  });
  cachedKey = cacheSignature;
  return cachedClient;
}
