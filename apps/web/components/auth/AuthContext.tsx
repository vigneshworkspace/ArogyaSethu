import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
} from 'react';
import { useAuth as useClerkAuth, useUser } from '@clerk/react';
import { User, UserRole } from '../../types';
import { apiFetch } from '../../services/api';
import { cleanName, realEmail } from '../../services/displayName';
import { initials } from '../ui/primitives';
import { ApiTokenBridge } from './ApiTokenBridge';

// Clerk owns identity/session. This context only surfaces the Django-side
// profile (role + verificationStatus + clerkId) loaded from GET /api/auth/me/.
// No passwords, no tokens in localStorage — the simplejwt login/register/refresh
// logic has been retired.

interface RawUser {
  id: number | string;
  name?: string;
  email?: string;
  role: string;
  verificationStatus?: User['verificationStatus'];
  clerkId?: string;
}

interface AuthState {
  user: User | null;
  loading: boolean;
  refreshMe: () => Promise<User | null>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

// What to call this person. Django's `name` wins when set; otherwise the Clerk
// session — which holds the full profile even when the JWT omits those claims —
// then the email's local part, and only then a neutral placeholder.
interface ClerkProfile {
  fullName?: string | null;
  firstName?: string | null;
  username?: string | null;
}
const PLACEHOLDER_NAME = 'User';
const clerkName = (clerk?: ClerkProfile | null): string =>
  [clerk?.fullName, clerk?.firstName, clerk?.username].map((c) => c?.trim()).find(Boolean) || '';

const resolveName = (raw: RawUser, clerk?: ClerkProfile | null): string => {
  const candidates = [cleanName(raw.name), clerkName(clerk), realEmail(raw.email)?.split('@')[0]];
  return candidates.map((c) => c?.trim()).find(Boolean) || PLACEHOLDER_NAME;
};

// Map the backend user payload → the app's User (initials derived locally so
// avatars stay consistent with the rest of the UI).
const toUser = (raw: RawUser, clerk?: ClerkProfile | null): User => {
  const name = resolveName(raw, clerk);
  return {
    id: String(raw.id),
    name,
    role: raw.role as UserRole,
    initials: initials(name),
    email: realEmail(raw.email),
    verificationStatus: raw.verificationStatus ?? null,
    clerkId: raw.clerkId,
  };
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Clerk is the session authority; we hydrate the Django profile from it.
  const { isLoaded, isSignedIn } = useClerkAuth();
  // Clerk's user object carries the display name even when the JWT does not,
  // so it fills the gap when Django has no name for this account.
  const { user: clerkUser } = useUser();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Read the live Clerk profile without making it a refreshMe dependency —
  // re-running the identity effect on every Clerk object change would refetch
  // /auth/me/ needlessly.
  const clerkRef = useRef<ClerkProfile | null>(null);
  clerkRef.current = clerkUser
    ? { fullName: clerkUser.fullName, firstName: clerkUser.firstName, username: clerkUser.username }
    : null;

  const refreshMe = useCallback(async (): Promise<User | null> => {
    const raw = await apiFetch<RawUser>('/auth/me/');
    const u = toUser(raw, clerkRef.current);
    setUser(u);
    return u;
  }, []);

  const updateUser = useCallback((u: User): void => {
    setUser({ ...u, initials: initials(u.name) });
  }, []);

  // Sync the Django profile with the Clerk session. Signed-in → fetch /me/;
  // signed-out → clear. Waits for Clerk to load first. <ApiTokenBridge/> (a
  // child, so its effect runs first) has already registered the token getter
  // by the time this fetch fires.
  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setUser(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    refreshMe()
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, refreshMe]);

  // If Clerk's profile resolves after /auth/me/ did, upgrade the placeholder
  // name in place. A name that came from Django or Clerk is never overwritten.
  const clerkDisplay = clerkName(clerkRef.current);
  useEffect(() => {
    if (!clerkDisplay) return;
    setUser((prev) =>
      prev && prev.name === PLACEHOLDER_NAME
        ? { ...prev, name: clerkDisplay, initials: initials(clerkDisplay) }
        : prev,
    );
  }, [clerkDisplay]);

  const value: AuthState = {
    user,
    loading,
    refreshMe,
    updateUser,
  };

  return (
    <AuthContext.Provider value={value}>
      <ApiTokenBridge />
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthState => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
