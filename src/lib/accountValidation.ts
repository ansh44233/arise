/** Pure sign-up checks shared by the API and tests. No imports. */

export const PASSWORD_MIN = 8;

/** Usernames: 2–32 letters, numbers, _ or . — unique ignoring case. */
export function cleanUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const u = raw.trim().replace(/^@/, '');
  return /^[A-Za-z0-9_.]{2,32}$/.test(u) ? u : null;
}

/** A user-facing problem with a new password, or null when it is fine. */
export function passwordProblem(pw: unknown): string | null {
  if (typeof pw !== 'string' || pw.length < PASSWORD_MIN) return `Password needs at least ${PASSWORD_MIN} characters.`;
  if (pw.length > 128) return 'Password can be at most 128 characters.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Use at least one letter and one number.';
  return null;
}

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const e = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254 ? e : null;
}

