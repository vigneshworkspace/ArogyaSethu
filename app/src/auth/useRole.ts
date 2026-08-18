// Resolve the caller's portal role from Clerk `publicMetadata.role`.
//
// The fallback here (missing / unknown role -> 'patient') MUST match the
// server-side default in `core.authentication.ClerkJWTAuthentication`
// (PRD §5.2 / §5.3) — the two defaults are required to agree.
import { useUser } from '@clerk/clerk-expo';

import { ENV } from '@/config/env';
import { getDemoRole } from './demoRole';

export type Role = 'patient' | 'doctor' | 'pharmacy' | 'admin';

export const VALID_ROLES: Role[] = ['patient', 'doctor', 'pharmacy', 'admin'];

export function normalizeRole(claimed: unknown): Role {
  return VALID_ROLES.includes(claimed as Role) ? (claimed as Role) : 'patient';
}

export function useRole(): Role {
  // Demo bypass: Clerk isn't mounted, so we must not call its hooks — return the
  // runtime-selected demo role instead. ENV.DEMO_BYPASS is a build-time constant,
  // so the hook order stays stable across renders.
  if (ENV.DEMO_BYPASS) return getDemoRole();
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { user } = useUser();
  const claimed = user?.publicMetadata?.role as string | undefined;
  return normalizeRole(claimed);
}
