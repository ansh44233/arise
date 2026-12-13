/**
 * Profile cosmetics for Veyra: avatar frames, card effects, banner presets and titles.
 * Pure data and validation so both the editor and the API agree on what is allowed.
 */

export const PROFILE_LIMITS = {
  displayName: 32,
  pronouns: 24,
  about: 400,
  status: 80,
  /** Max length of an uploaded image stored as a data URL. */
  avatarDataUrl: 400_000,
  bannerDataUrl: 1_200_000,
  /** Animated GIFs are kept as uploaded, so they get a little more room. */
  gifDataUrl: 2_000_000,
} as const;

export interface Unlockable {
  id: string;
  name: string;
  minLevel: number;
  description: string;
}

export const FRAMES: readonly Unlockable[] = [
  { id: 'none', name: 'Plain', minLevel: 1, description: 'Just your picture.' },
  { id: 'aura', name: 'Aura ring', minLevel: 1, description: 'A soft ring in your class colour.' },
  { id: 'gilt', name: 'Gilded', minLevel: 5, description: 'A gold frame with four gems.' },
  { id: 'runes', name: 'Runic circle', minLevel: 10, description: 'Slowly turning runes.' },
  { id: 'shard', name: 'Shard crown', minLevel: 20, description: 'Crystal shards orbit your picture.' },
];

export const EFFECTS: readonly Unlockable[] = [
  { id: 'none', name: 'None', minLevel: 1, description: 'A calm card.' },
  { id: 'motes', name: 'Motes', minLevel: 1, description: 'Light motes in your class colour.' },
  { id: 'petals', name: 'Petals', minLevel: 3, description: 'Petals drifting down.' },
  { id: 'embers', name: 'Embers', minLevel: 5, description: 'Sparks rising from below.' },
  { id: 'stars', name: 'Starfall', minLevel: 8, description: 'Twinkling stars.' },
  { id: 'storm', name: 'Storm', minLevel: 15, description: 'Rain and flashes of lightning.' },
];

export const TITLES: readonly Unlockable[] = [
  { id: 'newcomer', name: 'Newcomer', minLevel: 1, description: 'Everyone starts here.' },
  { id: 'wanderer', name: 'Wanderer', minLevel: 3, description: 'Reached level 3.' },
  { id: 'shardbearer', name: 'Shardbearer', minLevel: 5, description: 'Reached level 5.' },
  { id: 'realm-warden', name: 'Realm Warden', minLevel: 10, description: 'Reached level 10.' },
  { id: 'stormcaller', name: 'Stormcaller', minLevel: 15, description: 'Reached level 15.' },
  { id: 'veyra-legend', name: 'Legend of Veyra', minLevel: 25, description: 'Reached level 25.' },
];

/** Banner choices when no picture is uploaded. "class" shows the art of the user's class. */
export const BANNER_PRESETS: readonly { id: string; name: string; image: string | null }[] = [
  { id: 'class', name: 'My class', image: null },
  { id: 'gradient', name: 'Theme colours', image: null },
  { id: 'scene-1', name: 'The signal', image: '/art/story/scene-1.webp' },
  { id: 'scene-2', name: 'The silence', image: '/art/story/scene-2.webp' },
  { id: 'scene-3', name: 'The shards', image: '/art/story/scene-3.webp' },
  { id: 'scene-4', name: 'Drifting apart', image: '/art/story/scene-4.webp' },
  { id: 'scene-5', name: 'The glow', image: '/art/story/scene-5.webp' },
  { id: 'scene-6', name: 'The calling', image: '/art/story/scene-6.webp' },
];

export function isUnlocked(item: Unlockable, level: number): boolean {
  return level >= item.minLevel;
}

export function findItem(list: readonly Unlockable[], id: string | null | undefined): Unlockable | undefined {
  return list.find(i => i.id === id);
}

const HEX = /^#[0-9a-f]{6}$/i;

export interface ProfileInput {
  displayName?: unknown;
  pronouns?: unknown;
  about?: unknown;
  customStatus?: unknown;
  accentColor?: unknown;
  accentColor2?: unknown;
  profileFrame?: unknown;
  profileEffect?: unknown;
  profileTitle?: unknown;
  bannerPreset?: unknown;
  avatarUrl?: unknown;
  bannerUrl?: unknown;
}

export type ProfileUpdate = Partial<Record<
  'displayName' | 'pronouns' | 'about' | 'customStatus' | 'accentColor' | 'accentColor2' |
  'profileFrame' | 'profileEffect' | 'profileTitle' | 'bannerPreset' | 'avatarUrl' | 'bannerUrl',
  string | null
>>;

function text(v: unknown, max: number, field: string): string | null {
  if (v === null || v === '') return null;
  if (typeof v !== 'string') throw new Error(`${field} must be text`);
  const t = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (t.length > max) throw new Error(`${field} can be at most ${max} characters`);
  return t || null;
}

function image(v: unknown, field: string, dataMax: number): string | null {
  if (v === null || v === '') return null;
  if (typeof v !== 'string') throw new Error(`${field} must be an image`);
  if (/^https:\/\/\S{1,2000}$/i.test(v)) return v;
  const m = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.exec(v);
  if (!m) throw new Error(`${field} must be a PNG, JPG, WEBP or GIF image`);
  const max = m[1] === 'gif' ? PROFILE_LIMITS.gifDataUrl : dataMax;
  if (v.length > max) throw new Error(`${field} is too large, use a smaller picture`);
  return v;
}

function unlockable(v: unknown, list: readonly Unlockable[], level: number, field: string): string | null {
  if (v === null || v === '') return null;
  const item = typeof v === 'string' ? findItem(list, v) : undefined;
  if (!item) throw new Error(`Unknown ${field}`);
  if (!isUnlocked(item, level)) throw new Error(`${item.name} unlocks at level ${item.minLevel}`);
  return item.id;
}

/**
 * Checks a profile update against the limits and the user's level.
 * Only fields present in the input are returned. Throws an Error with a user-facing message when invalid.
 */
export function validateProfileUpdate(input: ProfileInput, level: number): ProfileUpdate {
  const out: ProfileUpdate = {};
  if (input.displayName !== undefined) out.displayName = text(input.displayName, PROFILE_LIMITS.displayName, 'Display name');
  if (input.pronouns !== undefined) out.pronouns = text(input.pronouns, PROFILE_LIMITS.pronouns, 'Pronouns');
  if (input.about !== undefined) out.about = text(input.about, PROFILE_LIMITS.about, 'About me');
  if (input.customStatus !== undefined) out.customStatus = text(input.customStatus, PROFILE_LIMITS.status, 'Status');
  for (const key of ['accentColor', 'accentColor2'] as const) {
    const v = input[key];
    if (v === undefined) continue;
    if (v === null || v === '') { out[key] = null; continue; }
    if (typeof v !== 'string' || !HEX.test(v)) throw new Error('Colours must look like #a1b2c3');
    out[key] = v.toLowerCase();
  }
  if (input.profileFrame !== undefined) out.profileFrame = unlockable(input.profileFrame, FRAMES, level, 'frame');
  if (input.profileEffect !== undefined) out.profileEffect = unlockable(input.profileEffect, EFFECTS, level, 'effect');
  if (input.profileTitle !== undefined) out.profileTitle = unlockable(input.profileTitle, TITLES, level, 'title');
  if (input.bannerPreset !== undefined) {
    const v = input.bannerPreset;
    if (v === null || v === '') out.bannerPreset = null;
    else if (typeof v === 'string' && BANNER_PRESETS.some(b => b.id === v)) out.bannerPreset = v;
    else throw new Error('Unknown banner');
  }
  if (input.avatarUrl !== undefined) out.avatarUrl = image(input.avatarUrl, 'Avatar', PROFILE_LIMITS.avatarDataUrl);
  if (input.bannerUrl !== undefined) out.bannerUrl = image(input.bannerUrl, 'Banner', PROFILE_LIMITS.bannerDataUrl);
  return out;
}
