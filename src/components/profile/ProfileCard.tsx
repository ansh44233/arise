'use client';

import { useId, type CSSProperties, type ReactNode } from 'react';
import { Crown, Gem, Hammer, MessageSquareText, Shield, Sunrise, Users } from 'lucide-react';
import { getClass } from '@/lib/classes';
import { levelFromXp, levelProgress, xpForLevel } from '@/lib/progression';
import { BANNER_PRESETS, findItem, TITLES } from '@/lib/profileStyle';
import MessageContent from '@/components/chat/MessageContent';
import styles from './ProfileCard.module.css';

export interface ProfileData {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  bannerPreset?: string | null;
  about?: string | null;
  pronouns?: string | null;
  customStatus?: string | null;
  accentColor?: string | null;
  accentColor2?: string | null;
  profileFrame?: string | null;
  profileEffect?: string | null;
  profileTitle?: string | null;
  badges?: string | null;
  className?: string | null;
  xp?: number | null;
  createdAt?: string | Date | null;
  premiumUntil?: string | Date | null;
  /** Shop items this user bought (only sent for your own profile). */
  ownedItems?: string[];
}

const BADGES: Record<string, { label: string; Icon: typeof Crown; color: string }> = {
  ASCENDED: { label: 'Ascended: supports Bimzi', Icon: Gem, color: '#ffd36e' },
  STAFF: { label: 'Bimzi staff', Icon: Shield, color: '#ff7ac6' },
  EARLY_SUPPORTER: { label: 'First light: one of the first ten travellers', Icon: Sunrise, color: '#f5c451' },
  OWNER: { label: 'Realm founder: owns a server', Icon: Crown, color: '#d9b56a' },
  ACTIVE_DEV: { label: 'Realm builder: founded two or more servers', Icon: Hammer, color: '#7ee0a1' },
  HYPESQUAD: { label: 'Party leader: five or more friends', Icon: Users, color: '#7fd3ff' },
  NITRO: { label: 'Storyteller: sent fifty or more messages', Icon: MessageSquareText, color: '#b79cff' },
};

/** Deterministic particle layout so server and client render the same markup. */
const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  x: (i * 37 + 11) % 100,
  d: 4 + ((i * 7) % 6),
  delay: -((i * 13) % 9),
  s: 0.6 + ((i * 5) % 5) / 6,
}));

/** The animated layer of a card effect; fills its nearest positioned parent. */
export function CardEffect({ effect }: { effect: string }) {
  return (
    <div className={`${styles.effect} ${styles[`fx_${effect}`] || ''}`} aria-hidden="true">
      {PARTICLES.map((pt, i) => (
        <i key={i} style={{ ['--x' as string]: `${pt.x}%`, ['--d' as string]: `${pt.d}s`, ['--delay' as string]: `${pt.delay}s`, ['--s' as string]: pt.s }} />
      ))}
    </div>
  );
}

export function AvatarFrame({ frame, src, letter, size = 92, status }: {
  frame?: string | null;
  src?: string | null;
  letter: string;
  size?: number;
  status?: 'online' | 'offline' | null;
}) {
  const f = frame || 'aura';
  const pathId = `rune${useId().replace(/:/g, '')}`;
  return (
    <div className={`${styles.frame} ${styles[`frame_${f}`] || ''}`} style={{ ['--size' as string]: `${size}px` }}>
      {f === 'runes' && (
        <svg className={styles.runes} viewBox="0 0 100 100" aria-hidden="true">
          <defs><path id={pathId} d="M50,50 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" /></defs>
          <text><textPath href={`#${pathId}`}>ᚠ ᚢ ᚦ ᚨ ᚱ ᚲ ᚷ ᚹ ᚺ ᚾ ᛁ ᛃ ᛇ ᛈ ᛉ ᛊ ᛏ ᛒ ᛖ ᛗ ᛚ ᛜ ᛞ ᛟ</textPath></text>
        </svg>
      )}
      {f === 'shard' && (
        <div className={styles.orbit} aria-hidden="true">{[0, 1, 2, 3, 4, 5].map(i => <i key={i} style={{ ['--k' as string]: i }} />)}</div>
      )}
      {f === 'gilt' && <div className={styles.gems} aria-hidden="true"><i /><i /><i /><i /></div>}
      {f === 'moon' && <div className={styles.moon} aria-hidden="true" />}
      {f === 'thorn' && <div className={styles.buds} aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6, 7].map(i => <i key={i} style={{ ['--k' as string]: i }} />)}</div>}
      {(f === 'flame' || f === 'prism' || f === 'eclipse') && <div className={styles.ring} aria-hidden="true" />}
      <div className={styles.avatar} style={src ? { backgroundImage: `url(${src})` } : undefined}>{!src && letter}</div>
      {status && <span className={`${styles.status} ${status === 'online' ? styles.online : ''}`} title={status === 'online' ? 'Online' : 'Offline'} />}
    </div>
  );
}

export function bannerStyle(p: ProfileData): CSSProperties {
  if (p.bannerUrl) return { backgroundImage: `url(${p.bannerUrl})` };
  const preset = p.bannerPreset || 'class';
  const cls = getClass(p.className);
  if (preset === 'class' && cls) return { backgroundImage: `url(/art/classes/${cls.id}.webp)`, backgroundPosition: 'center 18%' };
  const scene = BANNER_PRESETS.find(b => b.id === preset)?.image;
  if (scene) return { backgroundImage: `url(${scene})` };
  return { backgroundImage: 'linear-gradient(135deg, var(--pc1), var(--pc2))' };
}

export function themeVars(p: ProfileData): CSSProperties {
  const cls = getClass(p.className);
  const c1 = p.accentColor || cls?.color || '#7b6cff';
  const c2 = p.accentColor2 || '#1b1f45';
  return {
    ['--pc1' as string]: c1,
    ['--pc2' as string]: c2,
    ['--aura' as string]: cls?.color || c1,
    ['--aura-glow' as string]: cls?.glow || 'rgba(139,156,255,0.45)',
  };
}

export default function ProfileCard({ profile, online, variant = 'popout', children }: {
  profile: ProfileData;
  online?: boolean | null;
  variant?: 'popout' | 'preview';
  children?: ReactNode;
}) {
  const cls = getClass(profile.className);
  const xp = profile.xp || 0;
  const level = levelFromXp(xp);
  const progress = levelProgress(xp);
  const nextAt = xpForLevel(level + 1);
  const title = findItem(TITLES, profile.profileTitle);
  const name = profile.displayName || profile.username;
  const effect = profile.profileEffect && profile.profileEffect !== 'none' ? profile.profileEffect : null;
  const badges = (profile.badges || '').split(',').map(b => b.trim()).filter(b => BADGES[b]);
  const since = profile.createdAt ? new Date(profile.createdAt) : null;

  return (
    <div className={`${styles.card} ${variant === 'preview' ? styles.preview : ''}`} style={themeVars(profile)}>
      <div className={styles.banner} style={bannerStyle(profile)}>
        <div className={styles.levelGem} title={`Level ${level}`}><span>{level}</span></div>
      </div>

      {effect && <CardEffect effect={effect} />}

      <div className={styles.head}>
        <AvatarFrame frame={profile.profileFrame} src={profile.avatarUrl} letter={name.charAt(0).toUpperCase()} status={online == null ? null : online ? 'online' : 'offline'} />
        {badges.length > 0 && (
          <div className={styles.badges}>
            {badges.map(b => {
              const { Icon, label, color } = BADGES[b];
              return <span key={b} className={styles.badge} title={label} aria-label={label} style={{ color }}><Icon size={15} /></span>;
            })}
          </div>
        )}
      </div>

      <div className={styles.body}>
        <div className={styles.nameBlock}>
          <h3 className={styles.name}>{name}</h3>
          <div className={styles.handle}>
            <span>{profile.username}</span>
            {profile.pronouns && <span className={styles.pronouns}>{profile.pronouns}</span>}
          </div>
          {title && <div className={styles.title}>{title.name}</div>}
          {profile.customStatus && <div className={styles.bubble}>{profile.customStatus}</div>}
        </div>

        <div className={styles.panel}>
          {cls ? (
            <section className={styles.classRow}>
              <div className={styles.classText}>
                <strong>{cls.name}</strong>
                <span>{cls.shard}</span>
              </div>
              <div className={styles.power} title={cls.power.description}>{cls.power.name}</div>
            </section>
          ) : (
            <section className={styles.classRow}><div className={styles.classText}><strong>No class yet</strong><span>Not chosen</span></div></section>
          )}
          <div className={styles.xpRow}>
            <span>Level {level}</span>
            <div className={styles.xpBar}><i style={{ width: `${Math.max(3, progress * 100)}%` }} /></div>
            <span>{xp} / {nextAt} XP</span>
          </div>

          <section className={styles.section}>
            <h4>About me</h4>
            {profile.about ? <div className={styles.about}><MessageContent text={profile.about} /></div> : <p className={styles.empty}>Nothing written yet.</p>}
          </section>

          {since && !Number.isNaN(since.getTime()) && (
            <section className={styles.section}>
              <h4>Arrived in Veyra</h4>
              <p className={styles.meta}>{since.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            </section>
          )}
          {children && <div className={styles.actions}>{children}</div>}
        </div>
      </div>
    </div>
  );
}
