import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { profiles } from '../db/schema.ts';

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const envSecret = process.env['SESSION_SECRET'];
  return envSecret && envSecret.trim().length >= 16 ? envSecret.trim() : EPHEMERAL_FALLBACK_KEY;
}

export const SESSION_COOKIE_NAME = 'srf_session';
export const OWNER_ADMIN_EMAIL = (process.env['ADMIN_EMAIL'] || 'lodhimehak404@gmail.com')
  .trim()
  .toLowerCase();

export interface SessionPayload {
  profileId: string;
  role: string;
  exp: number;
}

export function signSessionToken(profileId: string, role: string, ttlSeconds = 60 * 60 * 24 * 7): string {
  const payload: SessionPayload = {
    profileId,
    role,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.profileId || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [salt, expectedHex] = stored.split(':');
    if (!salt || !expectedHex) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    result[k] = decodeURIComponent(v);
  }
  return result;
}

export function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

export interface AuthProfile {
  id: string;
  uid: string | null;
  name: string;
  email: string;
  role: 'student' | 'owner' | 'admin';
  phone: string;
  preferredCity: string;
  collegeOrCompany: string;
  monthlyBudget: number;
}

export interface AuthRequest extends Request {
  authProfile?: AuthProfile;
  firebaseUser?: {
    uid: string;
    email: string;
    name?: string;
  };
}

function sanitizeProfileRow(row: typeof profiles.$inferSelect): AuthProfile {
  const role =
    row.role === 'admin' || row.role === 'owner' ? row.role : 'student';
  return {
    id: row.id,
    uid: row.uid,
    name: row.name,
    email: row.email,
    role,
    phone: row.phone,
    preferredCity: row.preferredCity,
    collegeOrCompany: row.collegeOrCompany,
    monthlyBudget: row.monthlyBudget,
  };
}

function checkCookieCsrf(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function resolveAuth(req: AuthRequest): Promise<void> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) return;

    // 1) Try custom HMAC session token first if it has 2 dot-separated segments
    if (token.split('.').length === 2) {
      const payload = verifySessionToken(token);
      if (payload) {
        const rows = await db
          .select()
          .from(profiles)
          .where(eq(profiles.id, payload.profileId))
          .limit(1);
        if (rows[0]) {
          req.authProfile = sanitizeProfileRow(rows[0]);
          return;
        }
      }
    }

    // 2) Verify Firebase ID token via Firebase Admin SDK
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      const email = (decoded.email || '').trim().toLowerCase();
      req.firebaseUser = {
        uid: decoded.uid,
        email,
        name: typeof decoded.name === 'string' ? decoded.name : undefined,
      };
      const rowsByUid = await db
        .select()
        .from(profiles)
        .where(eq(profiles.uid, decoded.uid))
        .limit(1);
      if (rowsByUid[0]) {
        req.authProfile = sanitizeProfileRow(rowsByUid[0]);
        return;
      }
      if (email) {
        const rowsByEmail = await db
          .select()
          .from(profiles)
          .where(eq(profiles.email, email))
          .limit(1);
        if (rowsByEmail[0]) {
          req.authProfile = sanitizeProfileRow(rowsByEmail[0]);
          return;
        }
      }
    } catch {
      // Invalid or expired token
    }
    return;
  }

  // 3) Cookie session fallback with CSRF origin/header verification on state-changing requests
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && checkCookieCsrf(req)) {
    const payload = verifySessionToken(cookieToken);
    if (payload) {
      const rows = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, payload.profileId))
        .limit(1);
      if (rows[0]) {
        req.authProfile = sanitizeProfileRow(rows[0]);
      }
    }
  }
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    await resolveAuth(req);
  } catch (err) {
    console.error('Auth resolution error:', err);
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    await resolveAuth(req);
    if (!req.authProfile) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    next();
  } catch (err) {
    console.error('RequireAuth error:', err);
    res.status(401).json({ error: 'Unauthorized session.' });
  }
};

export const requireRole = (...roles: Array<'student' | 'owner' | 'admin'>) => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      await resolveAuth(req);
      if (!req.authProfile) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      if (!roles.includes(req.authProfile.role)) {
        res.status(403).json({ error: 'Forbidden: insufficient permissions for this action.' });
        return;
      }
      next();
    } catch (err) {
      console.error('Role auth error:', err);
      res.status(401).json({ error: 'Unauthorized session.' });
    }
  };
};
