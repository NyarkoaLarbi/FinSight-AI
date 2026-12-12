import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import type { UserRole } from '../src/types/finance.ts';

const TOKEN_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const SESSION_SECRET =
  process.env.FINSIGHT_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export interface TokenPayload {
  sub: string;
  role: UserRole;
  jti: string;
  iat: number;
  exp: number;
}

// In-memory store for one-time bootstrap hash and revoked token JTIs
let claimedPasscodeHash: string | null = null;
const revokedJtis = new Map<string, number>();

function pruneRevokedJtis(): void {
  const now = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedJtis.entries()) {
    if (exp <= now) {
      revokedJtis.delete(jti);
    }
  }
}

export function getPasscodeSource(): 'env' | 'bootstrap' | 'unset' {
  if (process.env.FINSIGHT_ADMIN_PASSCODE && process.env.FINSIGHT_ADMIN_PASSCODE.trim().length > 0) {
    return 'env';
  }
  if (claimedPasscodeHash !== null) {
    return 'bootstrap';
  }
  return 'unset';
}

export function hashPasscodeScrypt(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscodeScrypt(passcode: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(passcode, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function verifyEnvPasscode(passcode: string, envPasscode: string): boolean {
  const a = crypto.createHash('sha256').update(passcode, 'utf8').digest();
  const b = crypto.createHash('sha256').update(envPasscode, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

export function claimBootstrapPasscode(passcode: string): boolean {
  if (getPasscodeSource() !== 'unset') {
    return false;
  }
  claimedPasscodeHash = hashPasscodeScrypt(passcode);
  return true;
}

export function verifyWorkspacePasscode(passcode: string): { valid: boolean; source: 'env' | 'bootstrap' | 'unset' } {
  const envPass = process.env.FINSIGHT_ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) {
    return { valid: verifyEnvPasscode(passcode, envPass), source: 'env' };
  }
  if (claimedPasscodeHash !== null) {
    return { valid: verifyPasscodeScrypt(passcode, claimedPasscodeHash), source: 'bootstrap' };
  }
  return { valid: false, source: 'unset' };
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): Buffer {
  return Buffer.from(input, 'base64url');
}

export function issueBearerToken(role: UserRole): { token: string; expiresAt: number } {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + TOKEN_TTL_SECONDS;
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadObj: TokenPayload = {
    sub: 'sterlingbridge-workspace',
    role,
    jti: crypto.randomUUID(),
    iat: now,
    exp,
  };
  const payload = base64UrlEncode(JSON.stringify(payloadObj));
  const signingInput = `${header}.${payload}`;
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', SESSION_SECRET).update(signingInput).digest(),
  );
  return {
    token: `${signingInput}.${sig}`,
    expiresAt: exp * 1000,
  };
}

export function verifyBearerToken(token: string | undefined | null): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(signingInput).digest();
  let providedSig: Buffer;
  try {
    providedSig = base64UrlDecode(sigB64);
  } catch {
    return null;
  }
  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as TokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!payload.jti || !payload.exp || payload.exp <= now) return null;
    if (payload.role !== 'controller' && payload.role !== 'analyst') return null;
    pruneRevokedJtis();
    if (revokedJtis.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function revokeToken(payload: TokenPayload): void {
  pruneRevokedJtis();
  revokedJtis.set(payload.jti, payload.exp);
}

// Sliding-window rate limiter
export class SlidingWindowLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly hits: Map<string, number[]>;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.hits = new Map<string, number[]>();
  }

  peek(key: string): { allowed: boolean; retryAfterSeconds: number; remaining: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const timestamps = (this.hits.get(key) || []).filter((ts) => ts > cutoff);
    if (timestamps.length === 0) {
      this.hits.delete(key);
    } else {
      this.hits.set(key, timestamps);
    }

    if (timestamps.length >= this.maxRequests) {
      const oldestInWindow = timestamps[0] ?? now;
      const retryAfterMs = Math.max(1000, oldestInWindow + this.windowMs - now);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        remaining: 0,
      };
    }

    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
    };
  }

  record(key: string): void {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const timestamps = (this.hits.get(key) || []).filter((ts) => ts > cutoff);
    timestamps.push(now);
    this.hits.set(key, timestamps);

    if (this.hits.size > 2000) {
      for (const [k, list] of this.hits.entries()) {
        if (list.length === 0 || (list[list.length - 1] ?? 0) <= cutoff) {
          this.hits.delete(k);
        }
      }
    }
  }

  clear(key: string): void {
    this.hits.delete(key);
  }

  check(key: string): { allowed: boolean; retryAfterSeconds: number; remaining: number } {
    const status = this.peek(key);
    if (!status.allowed) {
      return status;
    }
    this.record(key);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, status.remaining - 1),
    };
  }
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a >= 224) return true; // multicast / reserved
  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIPv4(clean)) {
    return isPrivateOrReservedIpv4(clean);
  }
  if (net.isIPv6(clean)) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
      // Hex IPv4-mapped form e.g. ::ffff:7f00:1
      const hexParts = mapped.split(':');
      if (hexParts.length === 2) {
        const hi = Number.parseInt(hexParts[0], 16);
        const lo = Number.parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isPrivateOrReservedIpv4(ipv4);
        }
      }
      return true;
    }
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true; // ULA fc00::/7
    if (/^fe[89ab]/.test(clean)) return true; // link-local fe80::/10
    if (clean.startsWith('ff')) return true; // multicast
    return false;
  }
  return true;
}

export async function validateOutboundWebhookUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Webhook URL is malformed.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Webhook URL must use HTTPS.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Webhook URL must not include embedded credentials.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    throw new Error('Webhook host is not permitted.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Webhook target IP is in a restricted range.');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Webhook host could not be resolved.');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Webhook host resolves to a restricted IP address.');
    }
  }

  return parsed;
}
