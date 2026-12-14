import dns from 'node:dns';
import net from 'node:net';

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    value = (value << 8) + n;
  }
  return value >>> 0;
}

function inCidr4(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const base = ipv4ToInt(baseIp);
  if (base === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (base & mask);
}

export function isPrivateOrReservedIpv4(ip: string): boolean {
  const ipInt = ipv4ToInt(ip);
  if (ipInt === null) return true;
  return (
    inCidr4(ipInt, '0.0.0.0', 8) ||
    inCidr4(ipInt, '10.0.0.0', 8) ||
    inCidr4(ipInt, '100.64.0.0', 10) ||
    inCidr4(ipInt, '127.0.0.0', 8) ||
    inCidr4(ipInt, '169.254.0.0', 16) ||
    inCidr4(ipInt, '172.16.0.0', 12) ||
    inCidr4(ipInt, '192.0.0.0', 24) ||
    inCidr4(ipInt, '192.0.2.0', 24) ||
    inCidr4(ipInt, '192.88.99.0', 24) ||
    inCidr4(ipInt, '192.168.0.0', 16) ||
    inCidr4(ipInt, '198.18.0.0', 15) ||
    inCidr4(ipInt, '198.51.100.0', 24) ||
    inCidr4(ipInt, '203.0.113.0', 24) ||
    inCidr4(ipInt, '224.0.0.0', 4) ||
    inCidr4(ipInt, '240.0.0.0', 4)
  );
}

function expandIpv6(ip: string): number[] | null {
  const zoneIdx = ip.indexOf('%');
  const clean = (zoneIdx >= 0 ? ip.slice(0, zoneIdx) : ip).toLowerCase();

  // Handle embedded IPv4 suffix (e.g. ::ffff:127.0.0.1)
  let work = clean;
  const lastColon = work.lastIndexOf(':');
  if (lastColon >= 0 && work.slice(lastColon + 1).includes('.')) {
    const v4Part = work.slice(lastColon + 1);
    const v4Int = ipv4ToInt(v4Part);
    if (v4Int === null) return null;
    const hi = ((v4Int >>> 16) & 0xffff).toString(16);
    const lo = (v4Int & 0xffff).toString(16);
    work = `${work.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = work.split('::');
  if (halves.length > 2) return null;

  const parseGroups = (s: string) =>
    s === ''
      ? []
      : s.split(':').map((g) => {
          if (!/^[0-9a-f]{1,4}$/.test(g)) return NaN;
          return parseInt(g, 16);
        });

  const left = parseGroups(halves[0]);
  const right = halves.length === 2 ? parseGroups(halves[1]) : [];
  if (left.some(Number.isNaN) || right.some(Number.isNaN)) return null;

  if (halves.length === 1) {
    return left.length === 8 ? left : null;
  }

  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...Array<number>(missing).fill(0), ...right];
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.replace(/^\[|\]$/g, '');
  const version = net.isIP(ip);
  if (version === 4) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (version === 6) {
    const groups = expandIpv6(ip);
    if (!groups) return true;
    const isAllZero = groups.every((g) => g === 0);
    const isLoopback = groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1;
    if (isAllZero || isLoopback) return true;

    // fc00::/7 (Unique Local Address)
    if ((groups[0] & 0xfe00) === 0xfc00) return true;
    // fe80::/10 (Link-local)
    if ((groups[0] & 0xffc0) === 0xfe80) return true;
    // ff00::/8 (Multicast)
    if ((groups[0] & 0xff00) === 0xff00) return true;
    // 2001:db8::/32 (Documentation)
    if (groups[0] === 0x2001 && groups[1] === 0x0db8) return true;
    // IPv4-mapped IPv6 ::ffff:0:0/96
    const isV4Mapped =
      groups[0] === 0 &&
      groups[1] === 0 &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0 &&
      groups[5] === 0xffff;
    if (isV4Mapped) {
      const a = (groups[6] >>> 8) & 0xff;
      const b = groups[6] & 0xff;
      const c = (groups[7] >>> 8) & 0xff;
      const d = groups[7] & 0xff;
      return isPrivateOrReservedIpv4(`${a}.${b}.${c}.${d}`);
    }
    return false;
  }
  return true;
}

export type LookupFn = (
  hostname: string,
  options: { all: true }
) => Promise<Array<{ address: string; family: number }>>;

const defaultLookup: LookupFn = (hostname, options) => dns.promises.lookup(hostname, options);

export async function validateExternalEndpointUrl(
  rawUrl: string,
  options?: { requireHttps?: boolean; lookup?: LookupFn }
): Promise<{ ok: true; url: URL } | { ok: false; reason: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Endpoint URL is malformed.' };
  }

  if (options?.requireHttps) {
    if (parsed.protocol !== 'https:') {
      return { ok: false, reason: 'Custom endpoint URL must use HTTPS.' };
    }
  } else if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, reason: 'Endpoint URL must use HTTP or HTTPS.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Endpoint URL must not include embedded credentials.' };
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host) {
    return { ok: false, reason: 'Endpoint URL hostname is empty.' };
  }

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain')
  ) {
    return { ok: false, reason: 'Internal or loopback hostnames are not permitted.' };
  }

  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, reason: 'Private, loopback, or link-local IP addresses are not permitted.' };
    }
    return { ok: true, url: parsed };
  }

  const lookupFn = options?.lookup || defaultLookup;
  try {
    const records = await lookupFn(host, { all: true });
    if (!records || records.length === 0) {
      return { ok: false, reason: 'Endpoint hostname did not resolve to any IP address.' };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return {
          ok: false,
          reason: 'Endpoint resolves to a private, loopback, or reserved network address.',
        };
      }
    }
    return { ok: true, url: parsed };
  } catch {
    return { ok: false, reason: 'Unable to resolve endpoint hostname safely.' };
  }
}

export function shouldAttachServerOpenAiKey(
  customEndpoint: string,
  configuredServerBaseUrl: string | undefined
): boolean {
  const trimmedCustom = customEndpoint.trim();
  if (!trimmedCustom) {
    return Boolean(configuredServerBaseUrl?.trim());
  }
  if (!configuredServerBaseUrl?.trim()) {
    return false;
  }
  try {
    return new URL(trimmedCustom).origin === new URL(configuredServerBaseUrl.trim()).origin;
  } catch {
    return false;
  }
}

export interface ServerSupabaseAuthConfig {
  configured: boolean;
  requireAuth: boolean;
  url: string;
  anonKey: string;
}

export function getServerSupabaseAuthConfig(
  env: Record<string, string | undefined> = process.env
): ServerSupabaseAuthConfig {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();
  const requireAuth = (env.REQUIRE_SUPABASE_AUTH || '').trim().toLowerCase() === 'true';

  let validUrl = false;
  let apiOrigin = '';
  if (url) {
    try {
      const parsed = new URL(url);
      const isDashboardUrl =
        parsed.hostname.toLowerCase() === 'supabase.com' ||
        parsed.pathname.includes('/dashboard/');
      validUrl =
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') && !isDashboardUrl;
      if (validUrl) {
        apiOrigin = parsed.origin;
      }
    } catch {
      validUrl = false;
    }
  }

  return {
    configured: Boolean(validUrl && anonKey.length > 10),
    requireAuth,
    url: apiOrigin,
    anonKey,
  };
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^\s*Bearer\s+(\S+)\s*$/i);
  return match ? match[1] : null;
}

export type SupabaseAuthCheckResult =
  | { ok: true; mode: 'local_unconfigured' | 'supabase_verified'; userId: string | null; email?: string }
  | { ok: false; statusCode: 401 | 503; error: string };

export async function verifySupabaseAccessToken(
  authHeader: string | undefined,
  options?: {
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
  }
): Promise<SupabaseAuthCheckResult> {
  const cfg = getServerSupabaseAuthConfig(options?.env);

  if (!cfg.configured) {
    if (cfg.requireAuth) {
      return {
        ok: false,
        statusCode: 503,
        error: 'Supabase authentication is required, but SUPABASE_URL / SUPABASE_ANON_KEY are not configured.',
      };
    }
    return {
      ok: true,
      mode: 'local_unconfigured',
      userId: null,
    };
  }

  const token = extractBearerToken(authHeader);
  if (!token) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Authentication required. Please sign in before using IDRIS AI Coach.',
    };
  }

  const fetchFn = options?.fetchImpl || fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetchFn(`${cfg.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ok: false,
        statusCode: 401,
        error: 'Invalid or expired Supabase session token. Please sign in again.',
      };
    }

    const userJson = (await response.json()) as { id?: string; email?: string };
    if (!userJson?.id) {
      return {
        ok: false,
        statusCode: 401,
        error: 'Unable to verify authenticated user identity.',
      };
    }

    return {
      ok: true,
      mode: 'supabase_verified',
      userId: userJson.id,
      email: userJson.email,
    };
  } catch {
    return {
      ok: false,
      statusCode: 503,
      error: 'Unable to reach Supabase Auth verification service.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

