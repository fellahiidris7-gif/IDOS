import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  getServerSupabaseAuthConfig,
  shouldAttachServerOpenAiKey,
  validateExternalEndpointUrl,
  verifySupabaseAccessToken,
} from './serverSecurity';

const PORT = 3000;

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-3.1-flash-lite',
]);

const CoachRequestSchema = z.object({
  provider: z.enum(['gemini', 'openai_compatible']).default('gemini'),
  model: z.string().min(1).max(120).default('gemini-4-hydrogen'),
  customEndpoint: z.string().max(500).optional().default(''),
  mode: z.enum([
    'daily_planning',
    'learning_assistant',
    'project_assistant',
    'weekly_reflection',
    'knowledge_assistant',
    'accountability',
  ]),
  systemInstruction: z.string().min(1).max(6000),
  context: z.string().min(1).max(20000),
  message: z.string().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(6000),
      })
    )
    .max(16)
    .optional()
    .default([]),
});

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 25;
const rateLimiterBuckets = new Map<string, number[]>();

function isRateLimited(clientKey: string, now: number = Date.now()): boolean {
  const existing = rateLimiterBuckets.get(clientKey) || [];
  const recent = existing.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateLimiterBuckets.set(clientKey, recent);
    return true;
  }
  recent.push(now);
  rateLimiterBuckets.set(clientKey, recent);
  return false;
}

function normalizeProviderError(err: unknown): { statusCode: number; message: string } {
  const e = err as Error & { statusCode?: number; status?: number; name?: string };
  if (e?.name === 'AbortError') {
    return { statusCode: 504, message: 'Upstream AI endpoint timed out after 30 seconds.' };
  }
  const rawMessage = e?.message || 'AI provider request failed.';
  const rawCode = e?.statusCode || e?.status;

  // Handle wrapped JSON error strings returned by upstream SDKs cleanly
  let extractedCode = typeof rawCode === 'number' ? rawCode : 500;
  let cleanMessage = rawMessage;
  try {
    if (rawMessage.trim().startsWith('{')) {
      const parsed = JSON.parse(rawMessage) as { error?: { code?: number; message?: string; status?: string } };
      if (parsed.error?.code) extractedCode = parsed.error.code;
      if (parsed.error?.message) cleanMessage = parsed.error.message;
    }
  } catch {
    // keep rawMessage if not JSON
  }

  if (extractedCode === 401 || extractedCode === 403) {
    return {
      statusCode: 502,
      message: 'Upstream AI credential rejected. Verify server API key configuration.',
    };
  }
  if (extractedCode === 429) {
    return {
      statusCode: 429,
      message: 'AI provider rate limit reached. Please wait a moment and try again.',
    };
  }
  if (extractedCode === 503) {
    return {
      statusCode: 503,
      message: cleanMessage.slice(0, 260),
    };
  }

  const safeStatus = extractedCode >= 400 && extractedCode < 600 ? extractedCode : 500;
  return { statusCode: safeStatus, message: cleanMessage.slice(0, 260) };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGeminiProvider(params: {
  model: string;
  systemInstruction: string;
  context: string;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<{ text: string; model: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured in server environment.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  const resolvedModel = ALLOWED_GEMINI_MODELS.has(params.model)
    ? params.model
    : 'gemini-4-hydrogen';

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const historyLines = params.history
    .map((h) => `${h.role === 'user' ? 'User' : 'IDRIS AI'}: ${h.content}`)
    .join('\n\n');

  const promptPayload = [
    '=== GROUNDED USER DATA CONTEXT ===',
    params.context,
    historyLines ? `=== RECENT CONVERSATION ===\n${historyLines}` : '',
    `=== CURRENT REQUEST ===\n${params.message}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  let lastErr: unknown;
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: resolvedModel,
        contents: promptPayload,
        config: {
          systemInstruction: params.systemInstruction,
        },
      });

      const text = (response.text || '').trim();
      if (!text) {
        const err = new Error('Model returned an empty response.');
        (err as Error & { statusCode?: number }).statusCode = 502;
        throw err;
      }

      return { text, model: resolvedModel };
    } catch (err) {
      lastErr = err;
      const normalized = normalizeProviderError(err);
      const isTransient = normalized.statusCode === 503 || normalized.statusCode === 429;
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await sleep(attempt === 1 ? 450 : 1100);
    }
  }

  throw lastErr;
}

async function callOpenAICompatibleProvider(params: {
  model: string;
  customEndpoint: string;
  systemInstruction: string;
  context: string;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<{ text: string; model: string }> {
  const customTrimmed = params.customEndpoint.trim();
  const serverBase = (process.env.OPENAI_COMPATIBLE_BASE_URL || '').trim();
  const endpoint = customTrimmed || serverBase;

  if (!endpoint) {
    const err = new Error(
      'OpenAI-compatible endpoint URL is not configured. Provide a valid HTTPS endpoint or set OPENAI_COMPATIBLE_BASE_URL on the server.'
    );
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const safetyCheck = await validateExternalEndpointUrl(endpoint, {
    requireHttps: Boolean(customTrimmed),
  });
  if (!safetyCheck.ok) {
    const err = new Error(safetyCheck.reason);
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const normalizedUrl = endpoint.endsWith('/chat/completions')
    ? endpoint
    : `${endpoint.replace(/\/+$/, '')}/chat/completions`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  // Critical key isolation: never transmit server OPENAI_COMPATIBLE_API_KEY to untrusted custom endpoints
  const serverApiKey = process.env.OPENAI_COMPATIBLE_API_KEY || '';
  if (serverApiKey && shouldAttachServerOpenAiKey(customTrimmed, serverBase)) {
    headers.Authorization = `Bearer ${serverApiKey}`;
  }

  const messages = [
    {
      role: 'system',
      content: `${params.systemInstruction}\n\n=== GROUNDED USER DATA CONTEXT ===\n${params.context}`,
    },
    ...params.history.map((h) => ({
      role: h.role,
      content: h.content,
    })),
    { role: 'user', content: params.message },
  ];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const upstream = await fetch(normalizedUrl, {
      method: 'POST',
      headers,
      redirect: 'error',
      body: JSON.stringify({
        model: params.model,
        messages,
      }),
      signal: controller.signal,
    });

    if (!upstream.ok) {
      const bodyText = await upstream.text().catch(() => '');
      const err = new Error(
        `OpenAI-compatible endpoint responded with HTTP ${upstream.status}: ${bodyText.slice(0, 180)}`
      );
      (err as Error & { statusCode?: number }).statusCode = upstream.status === 429 ? 429 : 502;
      throw err;
    }

    const json = (await upstream.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = (json.choices?.[0]?.message?.content || '').trim();
    if (!text) {
      const err = new Error('Upstream endpoint returned an empty completion.');
      (err as Error & { statusCode?: number }).statusCode = 502;
      throw err;
    }
    return { text, model: params.model };
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const supabaseAuth = getServerSupabaseAuthConfig();
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      openAiCompatibleConfigured: Boolean(process.env.OPENAI_COMPATIBLE_BASE_URL),
      supabaseAuthConfigured: supabaseAuth.configured,
    });
  });

  app.post('/api/ai/coach', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(`ip:${clientIp}`)) {
      res.status(429).json({
        error: 'Rate limit exceeded for AI Coach requests. Please wait a minute.',
      });
      return;
    }

    const authResult = await verifySupabaseAccessToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.statusCode).json({ error: authResult.error });
      return;
    }
    if (authResult.userId && isRateLimited(`user:${authResult.userId}`)) {
      res.status(429).json({
        error: 'Rate limit exceeded for your account. Please wait a minute.',
      });
      return;
    }

    const parsed = CoachRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid request payload.',
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    const input = parsed.data;
    try {
      const result =
        input.provider === 'openai_compatible'
          ? await callOpenAICompatibleProvider({
              model: input.model,
              customEndpoint: input.customEndpoint,
              systemInstruction: input.systemInstruction,
              context: input.context,
              message: input.message,
              history: input.history,
            })
          : await callGeminiProvider({
              model: input.model,
              systemInstruction: input.systemInstruction,
              context: input.context,
              message: input.message,
              history: input.history,
            });

      res.json({
        reply: result.text,
        provider: input.provider,
        model: result.model,
      });
    } catch (err) {
      const normalized = normalizeProviderError(err);
      res.status(normalized.statusCode).json({
        error: normalized.message,
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (isProd && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // HMR is disabled in this environment; prevent @vite/client from opening a failing
    // WebSocket connection (which otherwise logs an error and throws an unhandled rejection).
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patchedCode = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* WebSocket HMR disabled in preview environment */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(patchedCode);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IDRIS OS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start IDRIS OS server:', err);
  process.exit(1);
});
