/** XP and level rules. Pure functions so they can be tested without a database. */

export const MESSAGE_XP = 2;
export const MESSAGE_MIN_WORDS = 3;
export const MESSAGE_COOLDOWN_MS = 30_000;
export const DAILY_MESSAGE_XP_CAP = 100;
export const MAX_LEVEL = 100;
export const CLASS_LOCK_DAYS = 30;

/** Total XP needed to reach `level`. Level 1 = 0 XP, level 5 = 576, level 15 = 7,056, level 30 = 30,276. */
export function xpForLevel(level: number): number {
  const l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return 36 * (l - 1) * (l - 1);
}

export function levelFromXp(xp: number): number {
  if (!Number.isFinite(xp) || xp <= 0) return 1;
  const level = Math.floor(Math.sqrt(xp / 36)) + 1;
  return Math.min(MAX_LEVEL, level);
}

/** Progress inside the current level, 0..1. */
export function levelProgress(xp: number): number {
  const level = levelFromXp(xp);
  if (level >= MAX_LEVEL) return 1;
  const start = xpForLevel(level);
  const end = xpForLevel(level + 1);
  return Math.min(1, Math.max(0, (xp - start) / (end - start)));
}

export function utcDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export interface XpState {
  xpToday: number;
  xpDay: string | null;
  lastXpAt: Date | null;
}

export interface XpResult {
  gain: number;
  xpToday: number;
  xpDay: string;
  lastXpAt: Date | null;
}

/** XP for one chat message: min words, cooldown and a daily cap stop farming. */
export function messageXp(content: string, state: XpState, now: Date): XpResult {
  const day = utcDay(now);
  const xpToday = state.xpDay === day ? state.xpToday : 0;
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  const cooledDown = !state.lastXpAt || now.getTime() - state.lastXpAt.getTime() >= MESSAGE_COOLDOWN_MS;
  const room = Math.max(0, DAILY_MESSAGE_XP_CAP - xpToday);
  const gain = words >= MESSAGE_MIN_WORDS && cooledDown ? Math.min(MESSAGE_XP, room) : 0;
  return {
    gain,
    xpToday: xpToday + gain,
    xpDay: day,
    lastXpAt: gain > 0 ? now : state.lastXpAt,
  };
}

/** A class can be changed only after the lock period since the last choice. */
export function canChangeClass(onboardedAt: Date | null, now: Date): boolean {
  if (!onboardedAt) return true;
  return now.getTime() - onboardedAt.getTime() >= CLASS_LOCK_DAYS * 24 * 60 * 60 * 1000;
}
