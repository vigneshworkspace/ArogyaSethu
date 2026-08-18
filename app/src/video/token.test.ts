// Check for the join-credential logic in token.ts. These are the branches that
// silently break a call if they regress: a missing App ID must NOT reach the
// SDK, "" must become null, and the renew timer must never be scheduled past
// expiry.
import { describe, expect, it } from '@jest/globals';

import { RENEW_LEAD_MS, formatElapsed, renewDelayMs, resolveJoinConfig } from './token';

const base = {
  appId: 'server-app-id',
  channelName: 'arogya-appt-1',
  uid: 4242,
  token: 'signed-token',
  expireAt: 2_000_000_000,
};

describe('resolveJoinConfig', () => {
  it('prefers the server App ID over the env fallback', () => {
    expect(resolveJoinConfig(base, 'env-app-id')?.appId).toBe('server-app-id');
  });

  it('falls back to the env App ID when the server has none', () => {
    expect(resolveJoinConfig({ ...base, appId: '' }, 'env-app-id')?.appId).toBe('env-app-id');
  });

  it('returns null when no App ID exists anywhere', () => {
    // The important one: joining with "" gives an opaque SDK error instead of a
    // message the user can act on.
    expect(resolveJoinConfig({ ...base, appId: '' }, '')).toBeNull();
  });

  it('returns null without a channel name', () => {
    expect(resolveJoinConfig({ ...base, channelName: '   ' }, 'env-app-id')).toBeNull();
  });

  it('maps a blank token to null for certificate-less projects', () => {
    // Agora treats "" as a malformed token but null as "testing mode".
    expect(resolveJoinConfig({ ...base, token: '' }, '')?.token).toBeNull();
    expect(resolveJoinConfig({ ...base, token: null }, '')?.token).toBeNull();
  });

  it('rejects out-of-range uids down to auto-assign', () => {
    expect(resolveJoinConfig({ ...base, uid: -1 }, '')?.uid).toBe(0);
    expect(resolveJoinConfig({ ...base, uid: 2 ** 32 }, '')?.uid).toBe(0);
    expect(resolveJoinConfig(base, '')?.uid).toBe(4242);
  });
});

describe('renewDelayMs', () => {
  it('schedules one lead-time before expiry', () => {
    const now = 1_000_000_000_000; // ms
    const expireAt = now / 1000 + 3600; // one hour out, in seconds
    expect(renewDelayMs(expireAt, now)).toBe(3600 * 1000 - RENEW_LEAD_MS);
  });

  it('never returns a negative delay for an expired token', () => {
    const now = 1_000_000_000_000;
    expect(renewDelayMs(now / 1000 - 60, now)).toBe(0);
  });

  it('refreshes immediately inside the lead window', () => {
    const now = 1_000_000_000_000;
    expect(renewDelayMs(now / 1000 + 10, now)).toBe(0);
  });

  it('treats a missing expiry as refresh-now rather than NaN', () => {
    expect(renewDelayMs(0, 1_000)).toBe(0);
    expect(renewDelayMs(Number.NaN, 1_000)).toBe(0);
  });
});

describe('formatElapsed', () => {
  it('pads minutes and seconds', () => {
    expect(formatElapsed(0)).toBe('00:00');
    expect(formatElapsed(65)).toBe('01:05');
    expect(formatElapsed(599)).toBe('09:59');
  });

  it('adds an hours segment past 3600s', () => {
    expect(formatElapsed(3661)).toBe('1:01:01');
  });

  it('clamps negatives', () => {
    expect(formatElapsed(-5)).toBe('00:00');
  });
});
