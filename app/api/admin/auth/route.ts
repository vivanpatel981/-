import { NextRequest, NextResponse } from 'next/server';
import {
  checkAndRecordAdminAttempt,
  hasEnvPasscodeOverride,
  isPasscodeConfigured,
  issueAdminSessionToken,
  setupInitialPasscode,
  verifyAdminPasscode,
  verifyAdminSessionToken,
} from '@/lib/admin-auth';

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim() || 'unknown';
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

export async function GET(req: NextRequest) {
  const configured = isPasscodeConfigured();
  const authHeader = req.headers.get('authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const authenticated = verifyAdminSessionToken(bearer);

  return NextResponse.json({
    configured,
    envManaged: hasEnvPasscodeOverride(),
    authenticated,
  });
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = checkAndRecordAdminAttempt(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: `Too many passcode attempts. Try again in ${rate.retryAfterSec ?? 60} seconds.`,
      },
      { status: 429 }
    );
  }

  let body: { action?: string; passcode?: string };
  try {
    body = (await req.json()) as { action?: string; passcode?: string };
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid request body.' },
      { status: 400 }
    );
  }

  const passcode = typeof body.passcode === 'string' ? body.passcode : '';
  const configured = isPasscodeConfigured();

  if (body.action === 'setup' && !configured) {
    const setupRes = setupInitialPasscode(passcode);
    if (!setupRes.ok) {
      return NextResponse.json(
        { ok: false, error: setupRes.error || 'Unable to configure passcode.' },
        { status: 400 }
      );
    }
    return NextResponse.json({
      ok: true,
      configured: true,
      token: issueAdminSessionToken(),
    });
  }

  if (!configured) {
    return NextResponse.json(
      { ok: false, needsSetup: true, error: 'Set an admin passcode first.' },
      { status: 400 }
    );
  }

  if (!verifyAdminPasscode(passcode)) {
    return NextResponse.json(
      { ok: false, error: 'Incorrect passcode.' },
      { status: 401 }
    );
  }

  return NextResponse.json({
    ok: true,
    configured: true,
    token: issueAdminSessionToken(),
  });
}
