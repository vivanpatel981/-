import { NextRequest, NextResponse } from 'next/server';
import {
  createFeedbackDocId,
  isHoneypotTriggered,
  validateFeedbackInput,
} from '@/lib/feedback-store';

const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_SUBMISSIONS_PER_WINDOW = 5;
const rateBuckets = new Map<string, number[]>();

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim() || 'unknown';
  }
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

export async function POST(req: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const bodyObj =
    rawBody && typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : {};

  // Silent honeypot trap for automated spam bots
  if (isHoneypotTriggered(typeof bodyObj.website === 'string' ? bodyObj.website : '')) {
    return NextResponse.json(
      {
        ok: true,
        id: createFeedbackDocId(),
        receivedAt: new Date().toISOString(),
      },
      { status: 201 }
    );
  }

  const ip = getClientIp(req);
  const now = Date.now();
  const recent = (rateBuckets.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= MAX_SUBMISSIONS_PER_WINDOW) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Too many feedback submissions from this network. Please wait a few minutes.',
      },
      { status: 429 }
    );
  }

  const validation = validateFeedbackInput({
    category: typeof bodyObj.category === 'string' ? bodyObj.category : '',
    rating: Number(bodyObj.rating),
    message: typeof bodyObj.message === 'string' ? bodyObj.message : '',
    email: typeof bodyObj.email === 'string' ? bodyObj.email : undefined,
    includeDeviceInfo: Boolean(bodyObj.includeDeviceInfo),
    deviceSummary:
      typeof bodyObj.deviceSummary === 'string' ? bodyObj.deviceSummary : undefined,
  });

  if (!validation.valid || !validation.sanitized) {
    return NextResponse.json(
      {
        ok: false,
        error: validation.error || 'Invalid feedback submission.',
        field: validation.field,
      },
      { status: 400 }
    );
  }

  recent.push(now);
  rateBuckets.set(ip, recent);

  return NextResponse.json(
    {
      ok: true,
      id: createFeedbackDocId(),
      receivedAt: new Date().toISOString(),
      category: validation.sanitized.category,
      rating: validation.sanitized.rating,
    },
    { status: 201 }
  );
}
