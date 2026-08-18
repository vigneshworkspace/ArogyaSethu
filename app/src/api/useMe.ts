// Fetches the authenticated user from GET /api/auth/me/ and exposes
// loading / error / retry state. Proves live Django data + that Clerk
// auto-provision / email-link succeeded (clerkId non-null after first sign-in).
import { useCallback, useEffect, useState } from 'react';

import { ENV } from '@/config/env';
import { getDemoRole } from '@/auth/demoRole';
import { useDjangoApi } from './django';
import { ApiError, Me } from './types';

export interface UseMeResult {
  me: Me | null;
  loading: boolean;
  error: ApiError | null;
  retry: () => void;
}

export function useMe(): UseMeResult {
  const { getMe } = useDjangoApi();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [nonce, setNonce] = useState(0);

  const retry = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    if (ENV.DEMO_BYPASS) {
      const role = getDemoRole();
      const name = `Demo ${role.charAt(0).toUpperCase()}${role.slice(1)}`;
      setMe({ id: 0, name, email: `${role}@demo.local`, role, clerkId: 'demo_user', initials: role.slice(0, 2).toUpperCase() });
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }
    getMe()
      .then((data) => {
        if (!cancelled) setMe(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err : new ApiError(0, 'Unexpected error'),
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // getMe is stable per Clerk session; nonce forces a manual retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);

  return { me, loading, error, retry };
}
