import crypto from 'node:crypto';

export interface AuthJwtPayload {
  sub: string;
  roleCode: string;
  branchId: string;
  tokenVersion?: number;
  iat: number;
  exp: number;
  jti: string;
}

const DEV_FALLBACK_SEED = 'grocematrix-erp-wave1-auth-secret-fallback-v1';

export function getJwtSecret(): string {
  const envSecret = typeof process.env.AUTH_SECRET === 'string' ? process.env.AUTH_SECRET.trim() : '';
  if (process.env.NODE_ENV === 'production') {
    if (envSecret.length < 32) {
      throw new Error('FATAL: AUTH_SECRET (>= 32 chars) must be set in production');
    }
    return envSecret;
  }
  if (envSecret.length >= 16) return envSecret;
  return crypto.createHash('sha256').update(DEV_FALLBACK_SEED).digest('hex');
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
  tokenVersion?: number;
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
    tokenVersion:
      typeof params.tokenVersion === 'number' && Number.isFinite(params.tokenVersion)
        ? Math.max(1, Math.floor(params.tokenVersion))
        : 1,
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
    if (
      !payload ||
      typeof payload.sub !== 'string' ||
      payload.sub.trim().length === 0 ||
      typeof payload.roleCode !== 'string' ||
      payload.roleCode.trim().length === 0 ||
      typeof payload.jti !== 'string' ||
      payload.jti.trim().length === 0 ||
      typeof payload.iat !== 'number' ||
      !Number.isFinite(payload.iat) ||
      typeof payload.exp !== 'number' ||
      !Number.isFinite(payload.exp) ||
      payload.iat >= payload.exp
    ) {
      return { valid: false, reason: 'MALFORMED' };
    }
    const nowSec = Math.floor(nowMs / 1000);
    // Reject future-dated tokens beyond 5 minutes clock skew
    if (payload.iat > nowSec + 300) {
      return { valid: false, reason: 'MALFORMED' };
    }
    if (nowSec >= payload.exp) {
      return { valid: false, reason: 'EXPIRED' };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: 'MALFORMED' };
  }
}
