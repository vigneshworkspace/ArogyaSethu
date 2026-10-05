// Synthetic-identity guards.
//
// When a Clerk token carries no `email` claim, the backend mints a placeholder
// address (`clerk_<sub>@users.noreply.arogya` — see core/authentication.py) so
// the row satisfies the unique-email constraint. It identifies an account; it
// is never a person's name and never a reachable address, so it must not reach
// a screen. Early builds let it leak into the display name and into the stored
// patient profile, so these guards also heal values already persisted.

const SYNTHETIC_EMAIL = /@users\.noreply\.arogya$/i;

export const isSyntheticEmail = (value?: string | null): boolean =>
  !!value && SYNTHETIC_EMAIL.test(value.trim());

// The email, or undefined when it is only a placeholder.
export const realEmail = (email?: string | null): string | undefined => {
  const e = email?.trim();
  return e && !isSyntheticEmail(e) ? e : undefined;
};

// A human-entered name, or '' when it is a placeholder address. A name that
// happens to be a real email is left alone — that is a user's own choice.
export const cleanName = (name?: string | null): string => {
  const n = name?.trim();
  return n && !isSyntheticEmail(n) ? n : '';
};
