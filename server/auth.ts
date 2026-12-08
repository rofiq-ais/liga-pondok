import type { Context } from 'hono';
import { sign, verify } from 'hono/jwt';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { JWTPayload } from 'hono/utils/jwt/types';

export const AUTH_COOKIE_NAME = 'lp_auth';
const PBKDF2_ITERATIONS = 100_000;
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7;

export interface AuthTokenPayload {
  userId: string;
  username: string;
  pondokId: string | null;
  slug: string | null;
  role: 'superadmin' | 'admin_pondok';
  exp: number;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const len = clean.length / 2;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function deriveKeyBits(password: string, salt: Uint8Array): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltCopy = new Uint8Array(salt);
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltCopy,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return new Uint8Array(derived);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hashBytes = await deriveKeyBits(password, salt);
  return `${bytesToHex(salt)}:${bytesToHex(hashBytes)}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [saltHex, expectedHashHex] = parts;
  if (!saltHex || !expectedHashHex || saltHex.length % 2 !== 0 || expectedHashHex.length % 2 !== 0) {
    return false;
  }
  const salt = hexToBytes(saltHex);
  const expected = hexToBytes(expectedHashHex);
  const actual = await deriveKeyBits(password, salt);
  return constantTimeEqual(actual, expected);
}

export async function createAuthToken(
  payload: Omit<AuthTokenPayload, 'exp'>,
  jwtSecret: string
): Promise<string> {
  const fullPayload: JWTPayload & Omit<AuthTokenPayload, 'exp'> = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
  };
  return await sign(fullPayload, jwtSecret, 'HS256');
}

export async function verifyAuthToken(
  token: string,
  jwtSecret: string
): Promise<AuthTokenPayload | null> {
  try {
    const decoded = await verify(token, jwtSecret, 'HS256');
    if (
      typeof decoded.userId !== 'string' ||
      typeof decoded.username !== 'string' ||
      (decoded.role !== 'superadmin' && decoded.role !== 'admin_pondok')
    ) {
      return null;
    }
    return {
      userId: decoded.userId,
      username: decoded.username,
      pondokId: typeof decoded.pondokId === 'string' ? decoded.pondokId : null,
      slug: typeof decoded.slug === 'string' ? decoded.slug : null,
      role: decoded.role,
      exp: typeof decoded.exp === 'number' ? decoded.exp : 0,
    };
  } catch {
    return null;
  }
}

function isSecureRequest(c: Context): boolean {
  const proto = c.req.header('x-forwarded-proto');
  if (proto) return proto === 'https';
  try {
    return new URL(c.req.url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function setAuthCookie(c: Context, token: string): void {
  setCookie(c, AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isSecureRequest(c),
    path: '/',
    maxAge: TOKEN_TTL_SECONDS,
  });
}

export function clearAuthCookie(c: Context): void {
  deleteCookie(c, AUTH_COOKIE_NAME, {
    path: '/',
  });
}

export function getAuthTokenFromCookie(c: Context): string | undefined {
  return getCookie(c, AUTH_COOKIE_NAME);
}
