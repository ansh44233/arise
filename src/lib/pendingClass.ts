'use client';

import { isClassId, type ClassId } from '@/lib/classes';

/** A class picked during the story before the person had an account; saved once they sign in. */
const KEY = 'arise.pendingClass';

export function setPendingClass(id: ClassId): void {
  localStorage.setItem(KEY, id);
}

export function getPendingClass(): ClassId | null {
  const v = localStorage.getItem(KEY);
  return isClassId(v) ? v : null;
}

export function clearPendingClass(): void {
  localStorage.removeItem(KEY);
}

/**
 * After sign-in: saves a pending class if there is one. Returns where to go next:
 * '/app' when the account has a class, '/welcome' when it still needs one.
 */
export async function finishOnboarding(token: string, currentClass?: string | null): Promise<'/app' | '/welcome'> {
  if (currentClass) { clearPendingClass(); return '/app'; }
  const pending = getPendingClass();
  if (!pending) return '/welcome';
  try {
    const res = await fetch('/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ className: pending }),
    });
    if (!res.ok) return '/welcome';
    const data = await res.json();
    const stored = localStorage.getItem('user');
    if (stored) localStorage.setItem('user', JSON.stringify({ ...JSON.parse(stored), className: data.className, xp: data.xp }));
    clearPendingClass();
    return '/app';
  } catch {
    return '/welcome';
  }
}

/** The story plays once per device. After that, signed-out visitors go to log in instead. */
const STORY_KEY = 'arise.storySeen';
export function hasSeenStory(): boolean {
  try { return localStorage.getItem(STORY_KEY) === '1'; } catch { return false; }
}
export function markStorySeen(): void {
  try { localStorage.setItem(STORY_KEY, '1'); } catch { /* private mode */ }
}
