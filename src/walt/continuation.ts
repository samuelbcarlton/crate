import { createHmac, timingSafeEqual } from 'node:crypto';
import type { WaltPreferenceSignals } from '../library/preference-signals.ts';

type Context = Readonly<{
  owner: string;
  request: string;
  preferences?: WaltPreferenceSignals;
}>;

const ttlMs = 10 * 60 * 1000;
const tokenFormat = /^(\d{1,16})\.([A-Za-z0-9_-]{43})$/;

export function createClarificationService(secret: Buffer, now: () => number = Date.now) {
  if (secret.length < 32) throw new Error('Clarification key must have at least 32 bytes.');

  function signature({ owner, request, preferences }: Context, expiry: string) {
    // The continuation belongs to a browser and an exact request context. Neither is encoded in the token.
    const context = JSON.stringify([
      'walt-duration-scope-v1', expiry, owner, request,
      preferences?.artistIds ?? null, preferences?.instruments ?? null, preferences?.comparisonWinners ?? null,
    ]);
    return createHmac('sha256', secret).update(context).digest();
  }

  return {
    issue(context: Context): string {
      const expiry = String(now() + ttlMs);
      return expiry + '.' + signature(context, expiry).toString('base64url');
    },
    verify(context: Context, token: unknown): 'valid' | 'invalid' | 'expired' {
      const parsed = typeof token === 'string' ? tokenFormat.exec(token) : null;
      const [, expiry, mac] = parsed ?? [];
      if (!expiry || !mac || !Number.isSafeInteger(Number(expiry))) return 'invalid';
      const supplied = Buffer.from(mac, 'base64url');
      if (supplied.toString('base64url') !== mac || !timingSafeEqual(supplied, signature(context, expiry))) return 'invalid';
      return Number(expiry) > now() ? 'valid' : 'expired';
    },
  };
}
