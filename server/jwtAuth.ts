import crypto from 'node:crypto';

export interface AuthJwtPayload {
  sub: string;
  roleCode: string;
  branchId: string;
  iat: number;
  exp: number;
  jti: string;
}

const DEFAULT_FALLBACK_SEED = 'grocematrix-erp-wave1-auth-secret-fallback-v1';
let warnedMissingSecret = false;

function getJwtSecret(): string {
  const envSecret = typeof process.env.AUTH_SECRET === 'string' ? process.env.AUTH_SECRET.trim() : '';
  if (envSecret.length >= 16) return envSecret;
  if (!warnedMissingSecret && process.env.NODE_ENV === 'production') {
    warnedMissingSecret = true;
    console.warn('[GroceMatrix Auth] AUTH_SECRET is not set or too short; using deterministic fallback secret.');
  }
  return crypto.createHash('sha256').update(DEFAULT_FALLBACK_SEED).digest('hex');
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  let padded = input.replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4 !== 0) padded += '=';
  return Buffer.from(padded, 'base64').toString('utf8');
}

function computeHmacSha256(signingInput: string, secret: string): string {
  return base64UrlEncode(crypto.createHmac('sha256', secret).update(signingInput).digest());
}

export function isSignedJwtToken(token: string): boolean {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0);
}

export function signAuthToken(params: {
  userId: string;
  roleCode: string;
  branchId?: string;
  ttlSeconds: number;
  issuedAtMs?: number;
  jti?: string;
}): { token: string; payload: AuthJwtPayload } {
  const nowSec = Math.floor((params.issuedAtMs ?? Date.now()) / 1000);
  const ttlSec = Math.max(60, Math.floor(params.ttlSeconds || 7200));
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload: AuthJwtPayload = {
    sub: String(params.userId),
    roleCode: String(params.roleCode),
    branchId: String(params.branchId || 'ALL'),
    iat: nowSec,
    exp: nowSec + ttlSec,
    jti: params.jti || crypto.randomUUID(),
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = computeHmacSha256(signingInput, getJwtSecret());

  return {
    token: `${signingInput}.${signature}`,
    payload,
  };
}

export function verifyAuthToken(token: string, nowMs: number = Date.now()): {
  valid: boolean;
  payload?: AuthJwtPayload;
  reason?: 'MALFORMED' | 'INVALID_SIGNATURE' | 'EXPIRED';
} {
  if (!isSignedJwtToken(token)) {
    return { valid: false, reason: 'MALFORMED' };
  }
  const [encodedHeader, encodedPayload, providedSig] = token.split('.');
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const expectedSig = computeHmacSha256(signingInput, getJwtSecret());

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }

  try {
    const header = JSON.parse(base64UrlDecode(encodedHeader));
    if (header?.alg !== 'HS256') {
      return { valid: false, reason: 'MALFORMED' };
    }
    const payload = JSON.parse(base64UrlDecode(encodedPayload)) as AuthJwtPayload;
    if (!payload || typeof payload.sub !== 'string' || typeof payload.exp !== 'number') {
      return { valid: false, reason: 'MALFORMED' };
    }
    const nowSec = Math.floor(nowMs / 1000);
    if (nowSec >= payload.exp) {
      return { valid: false, reason: 'EXPIRED' };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: 'MALFORMED' };
  }
}
