// LocalStorage flag marking a freshly signed-UP Clerk user who has not yet
// chosen a provider role. Consumed by the RolePicker gate in App. A returning
// patient (plain sign-in) never sets it, so they are not re-prompted. Cleared
// once the user commits to a role (incl. staying a patient), when the Login
// screen mounts, and on sign-out.
export const NEEDS_ROLE_CHOICE_KEY = 'arogya.needsRoleChoice';

// Per-identity marker recording that we have already decided whether to prompt
// this Clerk user. Prevents re-raising the picker after it is dismissed (e.g. a
// patient who stayed a patient) on reload, and stops a returning patient from
// being prompted on a fresh browser.
const ROLE_CHOICE_SEEN_KEY = 'arogya.roleChoiceSeenFor';

// A Clerk account created within this window is treated as a fresh sign-up (vs
// a returning user signing in on a new device/browser).
const FRESH_SIGNUP_WINDOW_MS = 10 * 60 * 1000;

export const needsRoleChoice = (): boolean =>
  typeof localStorage !== 'undefined' && localStorage.getItem(NEEDS_ROLE_CHOICE_KEY) === '1';

export const clearRoleChoice = (): void => {
  if (typeof localStorage !== 'undefined') localStorage.removeItem(NEEDS_ROLE_CHOICE_KEY);
};

// Raise the role-choice prompt for a genuinely fresh Clerk sign-up — but only
// once per identity. Called from App once the Clerk user + Django profile load;
// NOT set merely because the sign-up screen was visited. A returning patient
// (account older than the window) or one we've already handled is left alone.
export const maybeFlagRoleChoiceForNewUser = (
  clerkUserId: string,
  createdAtMs: number,
): void => {
  if (typeof localStorage === 'undefined') return;
  const alreadySeen = localStorage.getItem(ROLE_CHOICE_SEEN_KEY) === clerkUserId;
  if (!isFreshSignup(createdAtMs) || alreadySeen) return;
  localStorage.setItem(ROLE_CHOICE_SEEN_KEY, clerkUserId);
  localStorage.setItem(NEEDS_ROLE_CHOICE_KEY, '1');
};

// True while a Clerk account is recent enough to be treated as a fresh sign-up.
export const isFreshSignup = (createdAtMs: number): boolean =>
  Date.now() - createdAtMs < FRESH_SIGNUP_WINDOW_MS;

// The optional post-signup profile capture (CompleteProfile) is offered once
// per identity. These track that so it is not re-shown on later sign-ins.
const COMPLETE_PROFILE_SEEN_KEY = 'arogya.completeProfileSeenFor';

export const shouldOfferCompleteProfile = (clerkUserId: string): boolean =>
  typeof localStorage !== 'undefined' &&
  localStorage.getItem(COMPLETE_PROFILE_SEEN_KEY) !== clerkUserId;

export const markCompleteProfileSeen = (clerkUserId: string): void => {
  if (typeof localStorage !== 'undefined')
    localStorage.setItem(COMPLETE_PROFILE_SEEN_KEY, clerkUserId);
};
