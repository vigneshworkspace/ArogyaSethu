import { useEffect } from 'react';
import type { FC } from 'react';
import { useAuth } from '@clerk/react';
import { setTokenGetter } from '../../services/api';

// Bridges Clerk's session token into the plain fetch wrapper (services/api).
// Mounted under <ClerkProvider>, it registers an async getter so apiFetch can
// attach `Authorization: Bearer <token>` without importing Clerk hooks.
//
// Plain getToken() — NO JWT template. The Django backend verifies the default
// Clerk session token via JWKS; role/verification stay server-side.
export const ApiTokenBridge: FC = () => {
  const { getToken } = useAuth();

  useEffect(() => {
    setTokenGetter(() => getToken());
    return () => setTokenGetter(null);
  }, [getToken]);

  return null;
};
