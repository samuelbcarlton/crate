import { createHmac, timingSafeEqual } from 'node:crypto';
import { authorizeWaltCall, validateWaltOutput } from '../intelligence/agent-tools.ts';

export type WaltDraft = Readonly<{
  draftId: string;
  revision: 1;
  recordingIds: readonly string[];
}>;

type Approval =
  | { ok: true; receipt: WaltDraft }
  | { ok: false; reason: 'invalid' | 'expired' | 'mismatch' | 'unauthorized' };

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const identifier = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const ttlMs = 10 * 60 * 1000;

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function readDraft(value: Record<string, unknown>): WaltDraft | null {
  const { draftId, revision, recordingIds } = value;
  if (typeof draftId !== 'string' || !identifier.test(draftId) || revision !== 1
      || !Array.isArray(recordingIds) || recordingIds.length < 1 || recordingIds.length > 50
      || !recordingIds.every((id) => typeof id === 'string' && identifier.test(id))
      || new Set(recordingIds).size !== recordingIds.length) return null;
  return { draftId, revision, recordingIds };
}

export function createApprovalService(secret: Buffer, now: () => number = Date.now) {
  if (secret.length < 32) throw new Error('Approval key must have at least 32 bytes.');

  function signature(owner: string, body: string) {
    return createHmac('sha256', secret).update(JSON.stringify(['walt-save-v1', owner, body])).digest();
  }

  return {
    issue(owner: string, proposal: WaltDraft): string {
      const draft = readDraft(proposal);
      if (!uuid.test(owner) || !draft) throw new Error('Invalid approval context.');
      const body = Buffer.from(JSON.stringify({ ...draft, expiresAtMs: now() + ttlMs })).toString('base64url');
      return body + '.' + signature(owner, body).toString('base64url');
    },

    approve(owner: string, input: unknown): Approval {
      if (!uuid.test(owner)) return { ok: false, reason: 'unauthorized' };
      if (!object(input) || Object.keys(input).length !== 5 || input.confirm !== true
        || typeof input.token !== 'string' || input.token.length > 10000
        || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(input.token)) {
        return { ok: false, reason: 'invalid' };
      }
      const submitted = readDraft(input);
      if (!submitted) return { ok: false, reason: 'invalid' };
      const separator = input.token.indexOf('.');
      const body = input.token.slice(0, separator);
      const encoded = input.token.slice(separator + 1);
      const supplied = Buffer.from(encoded, 'base64url');
      const expected = signature(owner, body);
      if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
        return { ok: false, reason: 'unauthorized' };
      }

      const claims: unknown = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      if (!object(claims) || !Number.isSafeInteger(claims.expiresAtMs)
          || typeof claims.expiresAtMs !== 'number') {
        return { ok: false, reason: 'invalid' };
      }
      const draft = readDraft(claims);
      const nowMs = now();
      if (claims.expiresAtMs <= nowMs) return { ok: false, reason: 'expired' };
      if (!draft || JSON.stringify(draft) !== JSON.stringify(submitted)) return { ok: false, reason: 'mismatch' };

      const save = { draftId: draft.draftId, revision: draft.revision, idempotencyKey: draft.draftId };
      const decision = authorizeWaltCall('save_collection', save, {
        ownerId: owner,
        nowMs,
        approval: { ...save, tool: 'save_collection', ownerId: owner, expiresAtMs: claims.expiresAtMs },
      });
      const output = { collectionId: draft.draftId, revision: draft.revision };
      if (decision !== 'allow' || !validateWaltOutput('save_collection', output)) {
        return { ok: false, reason: 'unauthorized' };
      }
      return { ok: true, receipt: draft };
    },
  };
}
