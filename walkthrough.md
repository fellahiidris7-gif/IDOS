# Security Summary

**Reviewed Files**: 22  
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| API Key Exfiltration | `server.ts` | 158 | The server attached `OPENAI_COMPATIBLE_API_KEY` to outbound requests even when `customEndpoint` pointed to an arbitrary third-party host. | Critical | Fixed | Scoped server API key attachment via `shouldAttachServerOpenAiKey` in `serverSecurity.ts` so it is sent only to `OPENAI_COMPATIBLE_BASE_URL`'s exact origin. |
| Server-Side Request Forgery | `server.ts` | 46 | IPv6 loopback (`[::1]`), IPv4-mapped IPv6, numeric IPs, DNS rebinding, plaintext `http:` custom URLs, and redirects bypassed `isSafeExternalUrl`. | High | Fixed | Replaced with `validateExternalEndpointUrl` (`serverSecurity.ts`) enforcing HTTPS on custom URLs, CIDR blocks across IPv4/IPv6, `dns.promises.lookup` checks, and `redirect: 'error'`. |
| Unsafe Course Links | `src/views/LearningLabView.tsx` | 541 | Course `url` values were rendered in `<a href={course.url}>` without verifying `http:` or `https:` schemes, allowing `javascript:` links. | High | Fixed | Enforced shared `isSafeHttpUrl` validation (`src/utils/analytics.ts`) on both course creation/editing and link rendering. |
| Weak Backup Import Validation | `src/utils/analytics.ts` | 502 | `ImportStateSchema` used `z.array(z.any())` for entity collections, allowing malformed objects from untrusted JSON backups into application state. | High | Fixed | Replaced every `z.array(z.any())` entry with strict Zod object schemas for all 16 workspace collections. |
| Missing Rate Limiting & Error Leakage | `server.ts` | 227 | `/api/ai/coach` had no per-IP throttling and forwarded raw upstream JSON error payloads directly to the client. | High | Fixed | Added a 25 req/min sliding-window rate limiter, bounded retry backoff on transient 503/429 responses, timeout handling (`504`), and sanitized error normalization. |
| Incomplete Database Access Policies | `supabase/migrations/001_initial_schema.sql` | 272 | RLS policies omitted explicit `WITH CHECK` clauses and `public.ideas` lacked a table and owner policy. | High | Fixed | Added `public.ideas`, 24 foreign-key/date indexes, `updated_at` triggers, and explicit `USING` + `WITH CHECK` policies on all 19 tables. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Client Bundle | `server.ts`, `dist/` | `GEMINI_API_KEY` and `OPENAI_COMPATIBLE_API_KEY` are read solely via `process.env` on the server; production build scan confirmed zero secrets in `dist/`. |
| Safe Text Rendering | `src/views/SecondBrainView.tsx` | Markdown notes render via plain React JSX elements (`SafeMarkdownPreview`) with zero raw HTML injection sinks. |
| Resource & Link Hygiene | `src/views/ProjectStudioView.tsx`, `src/views/SecondBrainView.tsx` | External resource links validate `http:`/`https:` schemes via `isSafeHttpUrl` before saving or rendering. |
| Input Validation | `server.ts` | All `/api/ai/coach` requests are validated with `CoachRequestSchema` (Zod) with bounded string lengths and enum checks. |

---

## PoC Verification

### 1. API Key Isolation on Custom OpenAI-Compatible Endpoints

#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Origin Server Credential Exposure |
| Impact | Critical |
| Affected File | `server.ts:194`, `serverSecurity.ts:197` |
| Test Scenario | `shouldAttachServerOpenAiKey('https://evil.attacker.example/v1', 'https://api.openai.com/v1')` |

#### How It Was Fixed
Outbound `Authorization: Bearer` headers using `process.env.OPENAI_COMPATIBLE_API_KEY` are now gated by `shouldAttachServerOpenAiKey`, which requires `customEndpoint` to be empty or match the exact URL origin of `OPENAI_COMPATIBLE_BASE_URL`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Caller supplies `customEndpoint: "https://evil.attacker.example/v1"` to `/api/ai/coach` | Request enters `callOpenAICompatibleProvider` |
| 2 | `shouldAttachServerOpenAiKey` compares `new URL(customTrimmed).origin` with `new URL(serverBase).origin` | Origins do not match; returns `false` |
| 3 | `headers.Authorization` is omitted before `fetch()` executes | **Handled Safely** |

#### Conclusion
**Fix Verified** - Server-side OpenAI-compatible credentials can no longer be sent to arbitrary user-supplied endpoints.

---

### 2. Server-Side Request Forgery (IPv6 Loopback & Internal Network Probes)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Server-Side Request Forgery (SSRF) |
| Impact | High |
| Affected File | `server.ts:183`, `serverSecurity.ts:119` |
| Test Scenario | Live `POST /api/ai/coach` with `customEndpoint: "http://[::1]:3000/api/health"`, `"https://[::1]/v1"`, `"https://169.254.169.254/latest/meta-data/"`, `"https://2130706433/v1"`, `"https://[::ffff:127.0.0.1]/v1"` |

#### How It Was Fixed
`validateExternalEndpointUrl` enforces HTTPS for custom endpoints, strips IPv6 brackets, unmaps IPv4-in-IPv6 addresses, checks every IPv4/IPv6 CIDR range via `isPrivateOrReservedIp`, validates DNS A/AAAA records via `dns.promises.lookup`, and passes `redirect: 'error'` to `fetch()`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/ai/coach` receives `provider: "openai_compatible"` and `customEndpoint: "https://[::1]/v1"` | Zod schema passes input to `callOpenAICompatibleProvider` |
| 2 | `validateExternalEndpointUrl` strips `[` `]` to `::1` and invokes `isPrivateOrReservedIp("::1")` | Detected as loopback (`true`), returns `{ ok: false }` |
| 3 | Handler catches `statusCode: 400` before `fetch()` is ever invoked | **Handled Safely** (HTTP `400` returned) |

#### Conclusion
**Fix Verified** - All 8 live loopback, metadata, numeric IP, IPv4-mapped IPv6, plaintext HTTP, and invalid DNS probes returned HTTP `400` with zero outbound fetches.

---

### 3. Unsafe Course URL Injection & Malformed Backup Import

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe URL Scheme (`javascript:`) & Permissive JSON Schema |
| Impact | High |
| Affected File | `src/views/LearningLabView.tsx:213`, `src/utils/analytics.ts:489` |
| Test Scenario | Submitting `"javascript:alert(1)"` in Add Course modal and importing `{ "foo": "bar" }` or malformed task status in Settings |

#### How It Was Fixed
`isSafeHttpUrl` restricts course and resource URLs to `http:` and `https:` on both form submission and link rendering, and `ImportStateSchema` replaces `z.array(z.any())` with strict Zod schemas for all 16 collections.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User submits `"javascript:alert(1)"` in Course URL or uploads malformed JSON backup | Handler triggers `isSafeHttpUrl` or `validateImportState` |
| 2 | Protocol check rejects non-`http`/`https` schemes; Zod rejects invalid nested task/course fields | Validation error message displayed inline; state untouched |
| 3 | Malicious link is never rendered and malformed backup never reaches `localStorage` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Both unit tests (`analytics.test.ts`) and live headless Chromium E2E checks confirmed rejection of `javascript:` links and invalid JSON backups.
