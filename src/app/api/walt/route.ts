import { randomBytes, randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createApprovalService } from '../../../walt/approval';
import { runWalt } from '../../../walt/engine';
import { maxWaltRequestLength } from '../../../walt/contracts';
import { referenceCatalog } from '../../../walt/reference';

export const runtime = 'nodejs';

const cookieName = 'crate-walt-owner';
const localKey = randomBytes(32);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const maxBodyBytes = 15000;

function response(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function signingKey(request: NextRequest) {
  const configured = process.env.CRATE_APPROVAL_SECRET;
  if (configured && /^[a-f0-9]{64}$/i.test(configured)) return Buffer.from(configured, 'hex');
  if (process.env.VERCEL !== '1' && ['localhost', '127.0.0.1', '[::1]'].includes(request.nextUrl.hostname)) {
    return localKey;
  }
  return null;
}

async function readBody(request: NextRequest): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let length = 0;
  let body = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(body + decoder.decode());
      length += value.byteLength;
      if (length > maxBodyBytes) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
  } catch {
    await reader.cancel().catch(() => undefined);
    return null;
  } finally {
    reader.releaseLock();
  }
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
  const payload = await readBody(request);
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
  if (body.action !== 'run' || Object.keys(body).length !== 2 || query.length < 1 || query.length > maxWaltRequestLength) {
    return response({ error: 'invalid' }, 400);
  }

  try {
    // This route uses the mock adapter exclusively. Model credentials cannot change its behavior.
    const run = await runWalt(query, { catalog: referenceCatalog });
    if (!key || run.state !== 'awaiting-approval' || !run.proposal) return response({ run, token: null });

    const ownerId = owner || randomUUID();
    const token = createApprovalService(key).issue(ownerId, {
      draftId: run.proposal.draftId,
      revision: run.proposal.revision,
      recordingIds: run.proposal.items.map(({ recording }) => recording.id),
    });
    const result = response({ run, token });
    if (!owner) result.cookies.set(cookieName, ownerId, {
      httpOnly: true, sameSite: 'strict', secure: request.nextUrl.protocol === 'https:',
      path: '/api/walt', maxAge: 60 * 60 * 24,
    });
    return result;
  } catch {
    return response({ error: 'unavailable' }, 503);
  }
}
