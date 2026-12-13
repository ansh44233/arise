'use client';

import { useState } from 'react';
import { Check, Copy, Pencil } from 'lucide-react';
import { getClass } from '@/lib/classes';
import { levelFromXp, levelProgress } from '@/lib/progression';
import { AvatarFrame } from '@/components/profile/ProfileCard';
import styles from './panels.module.css';

interface AccountUser {
  id: string;
  username: string;
  email?: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  className?: string | null;
  xp?: number | null;
  profileFrame?: string | null;
}

/** "My Account": who you are in Veyra, and the sign-in details only you can see. */
export default function AccountPanel({ user, onEditProfile }: { user: AccountUser; onEditProfile: () => void }) {
  const cls = getClass(user.className);
  const xp = user.xp ?? 0;
  const level = levelFromXp(xp);
  const progress = Math.round(levelProgress(xp) * 100);
  const [showEmail, setShowEmail] = useState(false);
  const [copied, setCopied] = useState(false);

  const masked = user.email ? user.email.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => a + '•'.repeat(Math.min(b.length, 8)) + c) : '';

  const copyId = async () => {
    try { await navigator.clipboard.writeText(user.id); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ }
  };

  return (
    <div className={styles.panel}>
      <h2 className={styles.title}>My Account</h2>

      <section className={styles.hero} style={{ ['--hero-color' as string]: cls?.color || 'var(--veyra-gilt)' }}>
        <div
          className={styles.heroArt}
          style={cls ? { backgroundImage: `url(/art/classes/${cls.id}.webp)` } : undefined}
          aria-hidden
        />
        <div className={styles.heroBody}>
          <AvatarFrame frame={user.profileFrame || 'aura'} src={user.avatarUrl || undefined} letter={user.username.charAt(0).toUpperCase()} size={84} />
          <div className={styles.heroText}>
            <div className={styles.heroName}>{user.displayName || user.username}</div>
            <div className={styles.heroHandle}>@{user.username}</div>
            <div className={styles.heroMeta}>
              {cls ? <span className={styles.classChip}>{cls.name}</span> : <span className={styles.classChip}>No class yet</span>}
              <span>Level {level}</span>
            </div>
            <div className={styles.xpTrack} aria-label={`${progress}% to level ${level + 1}`}><span style={{ width: `${progress}%` }} /></div>
          </div>
          <button className={styles.primaryBtn} onClick={onEditProfile}><Pencil size={15} /> Edit profile</button>
        </div>
      </section>

      <section className={styles.card}>
        <h3 className={styles.cardTitle}>Sign-in details</h3>
        <div className={styles.row}>
          <div>
            <div className={styles.rowLabel}>Username</div>
            <div className={styles.rowValue}>@{user.username}</div>
            <div className={styles.rowHint}>Friends add you with this. It is exact, so share it as written.</div>
          </div>
        </div>
        <div className={styles.row}>
          <div>
            <div className={styles.rowLabel}>Email</div>
            <div className={styles.rowValue}>{showEmail ? user.email : masked}</div>
          </div>
          <button className={styles.ghostBtn} onClick={() => setShowEmail(v => !v)}>{showEmail ? 'Hide' : 'Show'}</button>
        </div>
        <div className={styles.row}>
          <div>
            <div className={styles.rowLabel}>Account ID</div>
            <div className={`${styles.rowValue} ${styles.mono}`}>{user.id}</div>
          </div>
          <button className={styles.ghostBtn} onClick={copyId}>{copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}</button>
        </div>
      </section>
    </div>
  );
}
