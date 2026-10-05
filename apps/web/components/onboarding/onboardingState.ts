// Once-per-identity gate for the welcome onboarding carousel, mirroring the
// localStorage helper style in components/auth/roleChoice.ts. We record the
// Clerk user id for whom onboarding has been shown so a returning user is not
// walked through the carousel again on every sign-in / reload.
const ONBOARDED_FOR_KEY = 'medic.onboardedFor';

// True when this identity has not yet seen onboarding (stored id differs).
export function shouldOfferOnboarding(clerkUserId: string): boolean {
  return (
    typeof localStorage !== 'undefined' &&
    localStorage.getItem(ONBOARDED_FOR_KEY) !== clerkUserId
  );
}

// Mark onboarding as seen for this identity (called on finish AND on skip).
export function markOnboardingSeen(clerkUserId: string): void {
  if (typeof localStorage !== 'undefined')
    localStorage.setItem(ONBOARDED_FOR_KEY, clerkUserId);
}
