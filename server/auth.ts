import crypto from 'node:crypto';
import type { Request, Response } from 'express';

const SESSION_COOKIE_NAME = 'clearledger_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

interface SessionTokenPayload {
  sub: number;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padLength = (4 - (input.length % 4)) % 4;
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLength);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function createSessionJwt(userId: number): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: userId,
      iat: now,
      exp: now + SESSION_TTL_SECONDS,
    })
  );
  const signingInput = `${header}.${payload}`;
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', SESSION_SECRET).update(signingInput).digest()
  );
  return `${signingInput}.${signature}`;
}

export function verifySessionJwt(token: string): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  const [header, payloadB64, sigB64] = parts;
  const signingInput = `${header}.${payloadB64}`;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', SESSION_SECRET).update(signingInput).digest()
  );

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(payloadB64)) as SessionTokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof parsed.sub !== 'number' ||
      !Number.isInteger(parsed.sub) ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= now
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length > 0) {
      return bearer;
    }
  }

  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  return cookieToken && cookieToken.length > 0 ? cookieToken : null;
}

export function setSessionCookie(res: Response, token: string): void {
  const cookieOptions =
    process.env.NODE_ENV === 'production'
      ? '; Secure; SameSite=None; Partitioned'
      : '; SameSite=Lax';

  const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(
    token
  )}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly${cookieOptions}`;

  res.setHeader('Set-Cookie', cookie);
}

export function clearSessionCookie(res: Response): void {
  const cookieOptions =
    process.env.NODE_ENV === 'production'
      ? '; Secure; SameSite=None; Partitioned'
      : '; SameSite=Lax';

  const cookie = `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly${cookieOptions}`;

  res.setHeader('Set-Cookie', cookie);
}

export function verifyCsrfProtection(req: Request): boolean {
  const xRequestedWith = req.headers['x-requested-with'];
  if (xRequestedWith === 'ClearLedger') {
    return true;
  }

  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.length > 0) {
    try {
      const originHost = new URL(origin).host;
      const expectedHost =
        (typeof req.headers['x-forwarded-host'] === 'string' &&
          req.headers['x-forwarded-host'].split(',')[0].trim()) ||
        req.headers.host ||
        '';
      return expectedHost.length > 0 && originHost === expectedHost;
    } catch {
      return false;
    }
  }

  return false;
}
