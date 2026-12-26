import { randomBytes, randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { parseWaltPreferenceSignals } from '../../../library/preference-signals';
import { createApprovalService } from '../../../walt/approval';
import { runWalt } from '../../../walt/engine';
import { maxWaltRequestLength } from '../../../walt/contracts';
import { libraryCatalog } from '../../../library/catalog';
import { readWaltBody } from '../../../walt/request-body';

export const runtime = 'nodejs';

const cookieName = 'crate-walt-owner';
const localKey = randomBytes(32);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

function response(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function signingKey(request: NextRequest) {
  const configured = process.env.CRATE_APPROVAL_SECRET;
  if (configured && /^[a-f0-9]{64}$/i.test(configured)) return Buffer.from(configured, 'hex');
  if (process.env.NODE_ENV === 'development' && process.env.VERCEL !== '1' && ['localhost', '127.0.0.1', '[::1]'].includes(request.nextUrl.hostname)) {
    return localKey;
  }
  return null;
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  // Next can normalize a loopback URL's hostname. The HTTP Host preserves the browser origin.
  const host = request.headers.get('host');
  if (!host || origin !== `${request.nextUrl.protocol}//${host}`) {
    return response({ error: 'unauthorized' }, 403);
  }
  if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') {
    return response({ error: 'invalid' }, 415);
  }
  const parsed = await readWaltBody(request);
  if (!parsed.ok) return response({ error: parsed.status === 408 ? 'timeout' : 'invalid' }, parsed.status);
  const payload = parsed.body;
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return response({ error: 'invalid' }, 400);
  }

  const body = payload as Record<string, unknown>;
  const key = signingKey(request);
  const ownerCookie = request.cookies.get(cookieName)?.value ?? '';
  const owner = uuid.test(ownerCookie) ? ownerCookie : '';
  if (body.action === 'approve') {
    if (!key) return response({ error: 'unavailable' }, 503);
    if (Object.keys(body).length !== 6) return response({ error: 'invalid' }, 400);
    const { token, confirm, draftId, revision, recordingIds } = body;
    const result = createApprovalService(key).approve(owner, { token, confirm, draftId, revision, recordingIds });
    if (!result.ok) {
      const status = result.reason === 'expired' ? 409 : result.reason === 'unauthorized' ? 403 : 400;
      return response({ error: result.reason }, status);
    }
    return response({ receipt: result.receipt });
  }

  const query = typeof body.request === 'string' ? body.request.trim() : '';
  const hasPreferences = Object.hasOwn(body, 'preferences');
  if (body.action !== 'run' || Object.keys(body).length !== (hasPreferences ? 3 : 2)
      || query.length < 1 || query.length > maxWaltRequestLength) {
    return response({ error: 'invalid' }, 400);
  }

  const preferenceSignals = hasPreferences ? parseWaltPreferenceSignals(body.preferences, libraryCatalog) : undefined;
  if (preferenceSignals === null) return response({ error: 'invalid' }, 400);
  try {
    // This route uses the mock adapter exclusively. Model credentials cannot change its behavior.
    const started = performance.now();
    const run = await runWalt(query, { catalog: libraryCatalog, preferenceSignals });
    const executionMs = Math.round(performance.now() - started);
    if (!key || run.state !== 'awaiting-approval' || !run.proposal) return response({ run, token: null, executionMs });

    const ownerId = owner || randomUUID();
    const token = createApprovalService(key).issue(ownerId, {
      draftId: run.proposal.draftId,
      revision: run.proposal.revision,
      recordingIds: run.proposal.items.map(({ recording }) => recording.id),
    });
    const result = response({ run, token, executionMs });
    if (!owner) result.cookies.set(cookieName, ownerId, {
      httpOnly: true, sameSite: 'strict', secure: request.nextUrl.protocol === 'https:',
      path: '/api/walt', maxAge: 60 * 60 * 24,
    });
    return result;
  } catch {
    return response({ error: 'unavailable' }, 503);
  }
}
