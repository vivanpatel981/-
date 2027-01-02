import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface AdminPasscodeRecord {
  salt: string;
  hash: string;
  createdAt: string;
}

const ADMIN_RECORD_FILENAME = '.glyphink-admin.json';
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_WINDOW = 8;
const MIN_PASSCODE_LENGTH = 8;

const ephemeralSigningKey = crypto.randomBytes(32);

interface AttemptTracker {
  count: number;
  windowStartMs: number;
}

const attemptBuckets = new Map<string, AttemptTracker>();

export function getAdminRecordPath(baseDir = process.cwd()): string {
  return path.join(baseDir, ADMIN_RECORD_FILENAME);
}

export function hasEnvPasscodeOverride(): boolean {
  return Boolean(process.env.ADMIN_FEEDBACK_PASSCODE?.trim());
}

export function isPasscodeConfigured(baseDir = process.cwd()): boolean {
  if (hasEnvPasscodeOverride()) return true;
  return fs.existsSync(getAdminRecordPath(baseDir));
}

export function validatePasscodeStrength(passcode: string): {
  valid: boolean;
  error?: string;
} {
  const clean = typeof passcode === 'string' ? passcode.trim() : '';
  if (clean.length < MIN_PASSCODE_LENGTH) {
    return {
      valid: false,
      error: `Passcode must be at least ${MIN_PASSCODE_LENGTH} characters long.`,
    };
  }
  if (clean.length > 128) {
    return {
      valid: false,
      error: 'Passcode must be under 128 characters.',
    };
  }
  return { valid: true };
}

export function hashPasscode(
  passcode: string,
  salt = crypto.randomBytes(16).toString('hex')
): AdminPasscodeRecord {
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return {
    salt,
    hash: derived,
    createdAt: new Date().toISOString(),
  };
}

export function verifyPasscodeAgainstRecord(
  passcode: string,
  record: Pick<AdminPasscodeRecord, 'salt' | 'hash'>
): boolean {
  if (!passcode || !record?.salt || !record?.hash) return false;
  try {
    const derivedHex = crypto.scryptSync(passcode, record.salt, 64).toString('hex');
    const a = Buffer.from(derivedHex, 'hex');
    const b = Buffer.from(record.hash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function setupInitialPasscode(
  passcode: string,
  baseDir = process.cwd()
): { ok: boolean; error?: string } {
  if (hasEnvPasscodeOverride()) {
    return {
      ok: false,
      error: 'Passcode is controlled by ADMIN_FEEDBACK_PASSCODE environment variable.',
    };
  }

  const strength = validatePasscodeStrength(passcode);
  if (!strength.valid) {
    return { ok: false, error: strength.error };
  }

  const target = getAdminRecordPath(baseDir);
  const record = hashPasscode(passcode);
  try {
    fs.writeFileSync(target, JSON.stringify(record, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
      flag: 'wx',
    });
    return { ok: true };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EEXIST') {
      return { ok: false, error: 'Admin passcode is already configured.' };
    }
    return { ok: false, error: 'Unable to save admin passcode configuration.' };
  }
}

export function verifyAdminPasscode(
  passcode: string,
  baseDir = process.cwd()
): boolean {
  const envPass = process.env.ADMIN_FEEDBACK_PASSCODE?.trim();
  if (envPass) {
    const a = crypto.createHash('sha256').update(passcode).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }

  const target = getAdminRecordPath(baseDir);
  if (!fs.existsSync(target)) return false;
  try {
    const parsed = JSON.parse(fs.readFileSync(target, 'utf8')) as AdminPasscodeRecord;
    return verifyPasscodeAgainstRecord(passcode, parsed);
  } catch {
    return false;
  }
}

function getSigningSecret(): Buffer {
  const envPass = process.env.ADMIN_FEEDBACK_PASSCODE?.trim();
  if (envPass) {
    return crypto.createHash('sha256').update(`glyphink-admin:${envPass}`).digest();
  }
  return ephemeralSigningKey;
}

export function issueAdminSessionToken(nowMs = Date.now()): string {
  const exp = nowMs + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${exp}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(
  token: string | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expRaw, nonce, sig] = parts;
  const exp = Number(expRaw);
  if (
    !Number.isFinite(exp) ||
    exp <= nowMs ||
    !/^[0-9a-f]+$/i.test(nonce) ||
    !/^[0-9a-f]{64}$/i.test(sig)
  ) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${expRaw}.${nonce}`)
    .digest('hex');

  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function checkAndRecordAdminAttempt(
  clientKey: string,
  nowMs = Date.now()
): { allowed: boolean; retryAfterSec?: number } {
  const current = attemptBuckets.get(clientKey);
  if (!current || nowMs - current.windowStartMs > LOCKOUT_WINDOW_MS) {
    attemptBuckets.set(clientKey, { count: 1, windowStartMs: nowMs });
    return { allowed: true };
  }
  if (current.count >= MAX_ATTEMPTS_PER_WINDOW) {
    const retryAfterSec = Math.ceil(
      (LOCKOUT_WINDOW_MS - (nowMs - current.windowStartMs)) / 1000
    );
    return { allowed: false, retryAfterSec };
  }
  current.count += 1;
  return { allowed: true };
}

export function resetAdminAttemptBucketsForTests(): void {
  attemptBuckets.clear();
}
