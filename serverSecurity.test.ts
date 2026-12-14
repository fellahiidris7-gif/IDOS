import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getServerSupabaseAuthConfig,
  isPrivateOrReservedIp,
  shouldAttachServerOpenAiKey,
  validateExternalEndpointUrl,
  verifySupabaseAccessToken,
} from './serverSecurity';

test('isPrivateOrReservedIp blocks IPv4 loopback, RFC1918, metadata, CGNAT, and bracketed/mapped IPv6', () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('172.16.4.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrReservedIp('100.64.0.1'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('[::1]'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('fc00::1'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);

  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('2606:4700:4700::1111'), false);
});

test('validateExternalEndpointUrl blocks IPv6 bracket loopback, numeric IPs, plaintext HTTP custom endpoints, and DNS rebinding', async () => {
  const ipv6Loopback = await validateExternalEndpointUrl('http://[::1]:3000/api/health', {
    requireHttps: false,
  });
  assert.equal(ipv6Loopback.ok, false);

  const customHttp = await validateExternalEndpointUrl('https://api.openai.com/v1', {
    requireHttps: true,
    lookup: async () => [{ address: '127.0.0.1', family: 4 }],
  });
  assert.equal(customHttp.ok, false);

  const plaintextCustom = await validateExternalEndpointUrl('http://api.openai.com/v1', {
    requireHttps: true,
    lookup: async () => [{ address: '104.18.7.192', family: 4 }],
  });
  assert.equal(plaintextCustom.ok, false);

  const validHttps = await validateExternalEndpointUrl('https://api.openai.com/v1', {
    requireHttps: true,
    lookup: async () => [{ address: '104.18.7.192', family: 4 }],
  });
  assert.equal(validHttps.ok, true);
});

test('shouldAttachServerOpenAiKey never leaks server API key to untrusted custom endpoints', () => {
  assert.equal(
    shouldAttachServerOpenAiKey('https://evil.attacker.example/v1', 'https://api.openai.com/v1'),
    false
  );
  assert.equal(shouldAttachServerOpenAiKey('https://evil.attacker.example/v1', undefined), false);
  assert.equal(shouldAttachServerOpenAiKey('', 'https://api.openai.com/v1'), true);
  assert.equal(
    shouldAttachServerOpenAiKey('https://api.openai.com/v1/chat', 'https://api.openai.com/v1'),
    true
  );
});

test('verifySupabaseAccessToken enforces JWT verification when Supabase is configured and respects REQUIRE_SUPABASE_AUTH', async () => {
  const localOk = await verifySupabaseAccessToken(undefined, { env: {} });
  assert.equal(localOk.ok, true);
  if (localOk.ok) assert.equal(localOk.mode, 'local_unconfigured');

  const strictUnconfigured = await verifySupabaseAccessToken(undefined, {
    env: { REQUIRE_SUPABASE_AUTH: 'true' },
  });
  assert.equal(strictUnconfigured.ok, false);
  if (!strictUnconfigured.ok) assert.equal(strictUnconfigured.statusCode, 503);

  const configuredEnv = {
    SUPABASE_URL: 'https://demo.supabase.co',
    SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.demo_anon_key',
  };

  const missingBearer = await verifySupabaseAccessToken(undefined, { env: configuredEnv });
  assert.equal(missingBearer.ok, false);
  if (!missingBearer.ok) assert.equal(missingBearer.statusCode, 401);

  const invalidToken = await verifySupabaseAccessToken('Bearer bad-jwt', {
    env: configuredEnv,
    fetchImpl: async () => new Response(JSON.stringify({ message: 'Invalid JWT' }), { status: 401 }),
  });
  assert.equal(invalidToken.ok, false);
  if (!invalidToken.ok) assert.equal(invalidToken.statusCode, 401);

  const validToken = await verifySupabaseAccessToken('Bearer valid-jwt', {
    env: configuredEnv,
    fetchImpl: async () =>
      new Response(JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', email: 'idris@example.com' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  });
  assert.equal(validToken.ok, true);
  if (validToken.ok) {
    assert.equal(validToken.mode, 'supabase_verified');
    assert.equal(validToken.userId, '11111111-1111-4111-8111-111111111111');
  }

  const dashboardUrlCfg = getServerSupabaseAuthConfig({
    VITE_SUPABASE_URL: 'https://supabase.com/dashboard/project/demo123/settings/api-keys',
    VITE_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.demo_anon_key',
  });
  assert.equal(dashboardUrlCfg.configured, false);
});
