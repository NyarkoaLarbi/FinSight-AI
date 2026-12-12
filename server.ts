import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { UserRole } from './src/types/finance.ts';
import { extractChatAnswer, normalizeDashboardPayload } from './server/normalize.ts';
import {
  claimBootstrapPasscode,
  getPasscodeSource,
  issueBearerToken,
  revokeToken,
  SlidingWindowLimiter,
  type TokenPayload,
  validateOutboundWebhookUrl,
  verifyBearerToken,
  verifyWorkspacePasscode,
} from './server/security.ts';

interface AuthenticatedRequest extends Request {
  auth?: TokenPayload;
}

const PORT = 3000;
const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '64kb' }));

// Return clean JSON for malformed request bodies
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'Malformed JSON request body.' });
    return;
  }
  next(err);
});

// Baseline security headers & prevent caching of API/auth responses
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
  }
  next();
});

const authLimiter = new SlidingWindowLimiter(12, 15 * 60 * 1000); // 12 failed attempts / 15 min
const chatLimiter = new SlidingWindowLimiter(15, 60 * 1000); // 15 req / min

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim().length > 0) {
    const first = fwd.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function parseRole(raw: unknown): UserRole {
  return raw === 'analyst' ? 'analyst' : 'controller';
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  const payload = verifyBearerToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Authentication required or session expired.' });
    return;
  }
  req.auth = payload;
  next();
}

// 1. Auth Status
app.get('/api/auth/status', (req: Request, res: Response) => {
  const token = extractBearer(req);
  const payload = verifyBearerToken(token);
  const source = getPasscodeSource();
  res.json({
    authenticated: payload !== null,
    needsBootstrap: source === 'unset',
    passcodeConfigured: source !== 'unset',
    role: payload ? payload.role : null,
    expiresAt: payload ? payload.exp * 1000 : null,
  });
});

// 2. First-Run Bootstrap Passcode Claim
app.post('/api/auth/bootstrap', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const limiterKey = `auth:${ip}`;
  const rate = authLimiter.peek(limiterKey);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({
      error: `Too many authentication attempts. Try again in ${rate.retryAfterSeconds}s.`,
      retryAfterSeconds: rate.retryAfterSeconds,
    });
    return;
  }

  if (getPasscodeSource() !== 'unset') {
    res.status(409).json({
      code: 'PASSCODE_ALREADY_CONFIGURED',
      error: 'Workspace passcode is already configured. Please sign in.',
    });
    return;
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  if (passcode.length < 8 || passcode.length > 128) {
    authLimiter.record(limiterKey);
    res.status(400).json({ error: 'Passcode must be between 8 and 128 characters.' });
    return;
  }

  const claimed = claimBootstrapPasscode(passcode);
  if (!claimed) {
    res.status(409).json({
      code: 'PASSCODE_ALREADY_CONFIGURED',
      error: 'Workspace passcode is already configured. Please sign in.',
    });
    return;
  }

  authLimiter.clear(limiterKey);
  const role = parseRole(req.body?.role);
  const session = issueBearerToken(role);
  res.status(201).json({
    token: session.token,
    role,
    expiresAt: session.expiresAt,
  });
});

// 3. Login
app.post('/api/auth/login', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const limiterKey = `auth:${ip}`;
  const rate = authLimiter.peek(limiterKey);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({
      error: `Too many authentication attempts. Try again in ${rate.retryAfterSeconds}s.`,
      retryAfterSeconds: rate.retryAfterSeconds,
    });
    return;
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  if (passcode.length === 0 || passcode.length > 128) {
    authLimiter.record(limiterKey);
    res.status(400).json({ error: 'Please enter a valid passcode.' });
    return;
  }

  const verification = verifyWorkspacePasscode(passcode);
  if (verification.source === 'unset') {
    res.status(409).json({
      code: 'PASSCODE_NOT_CONFIGURED',
      error: 'Workspace passcode has not been configured yet. Complete first-run setup.',
    });
    return;
  }
  if (!verification.valid) {
    authLimiter.record(limiterKey);
    res.status(401).json({ error: 'Invalid workspace passcode.' });
    return;
  }

  authLimiter.clear(limiterKey);
  const role = parseRole(req.body?.role);
  const session = issueBearerToken(role);
  res.json({
    token: session.token,
    role,
    expiresAt: session.expiresAt,
  });
});

// 4. Logout (Revoke JTI)
app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.auth) {
    revokeToken(req.auth);
  }
  res.json({ ok: true });
});

// 5. Config Readiness Flags Only (never returns secret values or URLs)
app.get('/api/config/status', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({
    dashboardConfigured: Boolean(process.env.N8N_DASHBOARD_URL?.trim()),
    chatConfigured: Boolean(process.env.N8N_CHAT_URL?.trim()),
    apiKeyConfigured: Boolean(process.env.N8N_API_KEY?.trim()),
    passcodeSource: getPasscodeSource(),
    role: req.auth?.role ?? 'analyst',
  });
});

// 6. Dashboard Proxy -> N8N_DASHBOARD_URL (15s timeout, SSRF check, normalized JSON)
app.get('/api/dashboard', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
  const rawUrl = process.env.N8N_DASHBOARD_URL?.trim();
  if (!rawUrl) {
    res.status(503).json({
      code: 'WEBHOOK_NOT_CONFIGURED',
      error: 'N8N_DASHBOARD_URL is not configured on the server.',
    });
    return;
  }

  let validatedUrl: URL;
  try {
    validatedUrl = await validateOutboundWebhookUrl(rawUrl);
  } catch (err) {
    res.status(400).json({
      code: 'INVALID_WEBHOOK_URL',
      error: err instanceof Error ? err.message : 'Dashboard webhook URL failed security validation.',
    });
    return;
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  const apiKey = process.env.N8N_API_KEY?.trim();
  if (apiKey) {
    headers['X-FinSight-Key'] = apiKey;
  }

  try {
    const upstream = await fetch(validatedUrl.toString(), {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });

    if (!upstream.ok) {
      res.status(502).json({
        code: 'UPSTREAM_ERROR',
        error: `Dashboard webhook returned HTTP ${upstream.status}.`,
      });
      return;
    }

    const json = (await upstream.json()) as unknown;
    const normalized = normalizeDashboardPayload(json);
    res.json(normalized);
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    res.status(isTimeout ? 504 : 502).json({
      code: isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_FETCH_FAILED',
      error: isTimeout
        ? 'Dashboard webhook timed out after 15 seconds.'
        : 'Unable to retrieve financial ledger from upstream webhook.',
    });
  }
});

// 7. AI Analyst Chat Proxy -> N8N_CHAT_URL (25s timeout, 1-1000 char validation, sliding-window rate limit)
app.post('/api/chat', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const ip = getClientIp(req);
  const limiterKey = `chat:${ip}:${req.auth?.jti || 'anon'}`;
  const rate = chatLimiter.check(limiterKey);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({
      error: `Rate limit reached for AI Analyst. Please wait ${rate.retryAfterSeconds} seconds.`,
      retryAfterSeconds: rate.retryAfterSeconds,
    });
    return;
  }

  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  if (question.length < 1 || question.length > 1000) {
    res.status(400).json({ error: 'Question must be between 1 and 1,000 characters.' });
    return;
  }

  const rawUrl = process.env.N8N_CHAT_URL?.trim();
  if (!rawUrl) {
    res.status(503).json({
      code: 'WEBHOOK_NOT_CONFIGURED',
      error: 'N8N_CHAT_URL is not configured on the server.',
    });
    return;
  }

  let validatedUrl: URL;
  try {
    validatedUrl = await validateOutboundWebhookUrl(rawUrl);
  } catch (err) {
    res.status(400).json({
      code: 'INVALID_WEBHOOK_URL',
      error: err instanceof Error ? err.message : 'Chat webhook URL failed security validation.',
    });
    return;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/plain',
  };
  const apiKey = process.env.N8N_API_KEY?.trim();
  if (apiKey) {
    headers['X-FinSight-Key'] = apiKey;
  }

  const contextStr =
    typeof req.body?.context === 'string' ? req.body.context.trim().slice(0, 400) : undefined;

  try {
    const upstream = await fetch(validatedUrl.toString(), {
      method: 'POST',
      headers,
      redirect: 'error',
      body: JSON.stringify({
        question,
        role: req.auth?.role ?? 'analyst',
        ...(contextStr ? { context: contextStr } : {}),
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (!upstream.ok) {
      res.status(502).json({
        code: 'UPSTREAM_ERROR',
        error: `AI Analyst webhook returned HTTP ${upstream.status}.`,
      });
      return;
    }

    const contentType = upstream.headers.get('content-type') || '';
    let answer = '';
    if (contentType.includes('application/json')) {
      const json = (await upstream.json()) as unknown;
      answer = extractChatAnswer(json);
    } else {
      answer = (await upstream.text()).trim();
    }

    if (!answer) {
      res.status(502).json({
        code: 'EMPTY_UPSTREAM_RESPONSE',
        error: 'AI Analyst webhook returned an empty response.',
      });
      return;
    }

    res.json({ answer });
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    res.status(isTimeout ? 504 : 502).json({
      code: isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_FETCH_FAILED',
      error: isTimeout
        ? 'AI Analyst webhook timed out after 25 seconds.'
        : 'Unable to reach AI Analyst upstream webhook.',
    });
  }
});

// Unknown API routes always return JSON 404
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer(): Promise<void> {
  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`FinSight AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FinSight AI server:', err);
  process.exit(1);
});
