import crypto from 'node:crypto';

export interface StoredPasscodeHash {
  salt: string;
  hash: string;
}

interface ActiveSession {
  token: string;
  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const activeSessions = new Map<string, ActiveSession>();

export function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

export function hashPasscode(passcode: string): StoredPasscodeHash {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPasscodeAgainstHash(
  candidate: string,
  stored: StoredPasscodeHash | null
): boolean {
  if (!stored || !stored.salt || !stored.hash) return false;
  try {
    const candidateBuf = crypto.scryptSync(candidate, stored.salt, 64);
    const storedBuf = Buffer.from(stored.hash, 'hex');
    if (candidateBuf.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(candidateBuf, storedBuf);
  } catch {
    return false;
  }
}

export function verifyPasscodeConstantTime(candidate: string, expected: string): boolean {
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyAdminPasscode(
  candidate: string,
  storedHash: StoredPasscodeHash | null
): boolean {
  const envPasscode = getEnvAdminPasscode();
  if (envPasscode) {
    return verifyPasscodeConstantTime(candidate, envPasscode);
  }
  return verifyPasscodeAgainstHash(candidate, storedHash);
}

export function createAdminSession(): string {
  pruneExpiredSessions();
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  activeSessions.set(token, {
    token,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  return token;
}

export function verifyAdminSessionToken(token: string | null | undefined): boolean {
  if (!token) return false;
  const session = activeSessions.get(token);
  if (!session) return false;
  if (Date.now() > session.expiresAt) {
    activeSessions.delete(token);
    return false;
  }
  return true;
}

export function revokeAdminSession(token: string | null | undefined): void {
  if (!token) return;
  activeSessions.delete(token);
}

export function revokeAllAdminSessions(): void {
  activeSessions.clear();
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [token, session] of activeSessions.entries()) {
    if (now > session.expiresAt) {
      activeSessions.delete(token);
    }
  }
}
